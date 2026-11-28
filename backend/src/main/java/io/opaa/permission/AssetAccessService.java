package io.opaa.permission;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.opaa.api.types.AccessBasis;
import io.opaa.api.types.AssetGrantSubjectType;
import io.opaa.api.types.AssetRole;
import io.opaa.instance.BusBoundCache;
import io.opaa.instance.InvalidationBus;
import io.opaa.instance.InvalidationSubscriber;
import io.opaa.observability.MeteredCaches;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * The one rights formula for an asset of any {@link AssetType}: the highest role a user reaches and
 * the asset ids they may read - via direct grant, group grant or grant to "Alle Konten" (ADR-0037).
 * {@link #effectiveRole} is cached per asset, invalidated after commit and on every instance when
 * {@code asset_grants} changes (ADR-0053, Entscheidung 5); {@link #readableAssetIds} (search
 * filter) is never cached. No system-admin bypass anywhere in this class (ADR-0036, Entscheidung
 * 1).
 */
@Component
public class AssetAccessService implements InvalidationSubscriber, MeteredCaches {

  private final AssetGrantRepository grantRepository;
  private final GroupMembershipResolver membershipResolver;
  private final GroupSubjectDirectory groupDirectory;
  private final Clock clock;
  private final BusBoundCache<AssetKey, List<AssetGrant>> grantsByAsset;

  public AssetAccessService(
      AssetGrantRepository grantRepository,
      GroupMembershipResolver membershipResolver,
      GroupSubjectDirectory groupDirectory,
      Clock clock,
      InvalidationBus bus) {
    this.grantRepository = grantRepository;
    this.membershipResolver = membershipResolver;
    this.groupDirectory = groupDirectory;
    this.clock = clock;
    // Same reasoning as GroupMembershipResolver#groupIdsByUser: a stale entry only ever grants
    // access a moment too long between a completed transaction's invalidation and the next read,
    // never too little - invalidateAsset below, called post-commit, is the primary correctness
    // mechanism. Time-based expiry is a safety net only.
    Cache<AssetKey, List<AssetGrant>> cache =
        Caffeine.newBuilder()
            .maximumSize(50_000)
            .expireAfterWrite(Duration.ofMinutes(10))
            .recordStats()
            .build();
    this.grantsByAsset = new BusBoundCache<>(cache, bus);
  }

  @Override
  public Set<String> invalidationTopics() {
    return Set.of(GroupMembershipResolver.RIGHTS_TOPIC);
  }

  @Override
  public void invalidateAll() {
    grantsByAsset.invalidateAll();
  }

  /** The cache key: an asset id alone is not unique across asset types. */
  private record AssetKey(AssetType assetType, UUID assetId) {}

  /** The highest {@link AssetRole} {@code userId} holds on the asset, or {@code null} if none. */
  public AssetRole effectiveRole(AssetType assetType, UUID assetId, UUID userId) {
    Set<UUID> groupIds = membershipResolver.groupIdsForUser(userId);
    return bestRole(cachedGrants(assetType, assetId), userId, groupIds, Instant.now(clock));
  }

  /**
   * Whether {@code userId} holds at least {@code role} on the asset through one unexpired grant
   * that lasts at least until {@code until} - {@code null}: without end. What a person may hand on
   * to a recipient that reaches themselves is bounded by this.
   */
  public boolean holdsUntil(
      AssetType assetType, UUID assetId, UUID userId, AssetRole role, Instant until) {
    Instant now = Instant.now(clock);
    Set<UUID> groupIds = membershipResolver.groupIdsForUser(userId);
    return cachedGrants(assetType, assetId).stream()
        .filter(grant -> !grant.isExpired(now))
        .filter(grant -> grant.getRole().atLeast(role))
        .filter(grant -> reaches(grant, userId, groupIds))
        .anyMatch(
            grant ->
                grant.getExpiresAt() == null
                    || (until != null && !until.isAfter(grant.getExpiresAt())));
  }

  /**
   * The effective {@link AssetRole} for every one of {@code assetIds}, for {@code userId}, read in
   * one uncached query - as fresh as {@link #readableAssetIds}, unlike the cached {@link
   * #effectiveRole}.
   *
   * @return one entry per requested id; {@code null} value where nothing reaches the user.
   */
  public Map<UUID, AssetRole> effectiveRoles(AssetType assetType, Set<UUID> assetIds, UUID userId) {
    Instant now = Instant.now(clock);
    Set<UUID> groupIds = membershipResolver.groupIdsForUser(userId);
    Map<UUID, List<AssetGrant>> grantsByAssetId =
        grantRepository.findByAssetTypeAndAssetIdIn(assetType, assetIds).stream()
            .collect(Collectors.groupingBy(AssetGrant::getAssetId));

    Map<UUID, AssetRole> roles = new HashMap<>();
    for (UUID assetId : assetIds) {
      roles.put(
          assetId,
          bestRole(grantsByAssetId.getOrDefault(assetId, List.of()), userId, groupIds, now));
    }
    return roles;
  }

  /**
   * Every asset id of {@code assetType} in {@code organizationId} that {@code userId} may read:
   * direct grants, grants to the groups the user currently belongs to, and grants to "Alle
   * Beschaeftigten". Space associations appear nowhere in this formula.
   */
  public Set<UUID> readableAssetIds(AssetType assetType, UUID userId, UUID organizationId) {
    return readableAssets(assetType, userId, organizationId).all();
  }

  /**
   * The assets of {@link #readableAssetIds}, split by the way of the formula that reaches each -
   * one asset may stand in several parts. Uncached like {@link #readableAssetIds}.
   */
  public ReadableAssets readableAssets(AssetType assetType, UUID userId, UUID organizationId) {
    Instant now = Instant.now(clock);
    Set<UUID> groupIds = membershipResolver.groupIdsForUser(userId);
    Set<UUID> byDirectGrant =
        grantRepository.findReadableAssetIdsByDirectGrant(assetType, userId, organizationId, now);
    Set<UUID> byGroupGrant =
        groupIds.isEmpty()
            ? Set.of()
            : grantRepository.findReadableAssetIdsByGroupGrant(
                assetType, groupIds, organizationId, now);
    return new ReadableAssets(
        byDirectGrant, byGroupGrant, allAccountsAssetIds(assetType, organizationId, now));
  }

  /**
   * Every asset id of {@code assetType} a <b>permission profile</b> may read: the group's own
   * non-expired grants plus every asset granted to "Alle Konten" - the group-shaped counterpart of
   * {@link #readableAssetIds}, deliberately without the direct user grants: a profile is a group,
   * not a person (ADR-0036 Entscheidung 7). Uncached for the same reason. A deactivated group's own
   * grants reach nobody (Entscheidung 14), so its profile reads "Alle Konten" alone.
   */
  public Set<UUID> readableAssetIdsForGroup(
      AssetType assetType, UUID groupId, UUID organizationId) {
    Instant now = Instant.now(clock);
    Set<UUID> readable = new HashSet<>(allAccountsAssetIds(assetType, organizationId, now));
    if (membershipResolver.deactivatedAmong(Set.of(groupId)).isEmpty()) {
      readable.addAll(
          grantRepository.findReadableAssetIdsByGroupGrant(
              assetType, Set.of(groupId), organizationId, now));
    }
    return readable;
  }

  /**
   * How many assets of {@code assetType} each of {@code groupIds} may read, by the formula of
   * {@link #readableAssetIdsForGroup} - in two queries for the whole set rather than two per group,
   * which the administration's profile picker would otherwise pay per row. Every requested id gets
   * an entry, including a group without any grant.
   */
  public Map<UUID, Integer> readableAssetCountsForGroups(
      AssetType assetType, Collection<UUID> groupIds, UUID organizationId) {
    Instant now = Instant.now(clock);
    Set<UUID> allAccounts = allAccountsAssetIds(assetType, organizationId, now);
    Set<UUID> deactivated = membershipResolver.deactivatedAmong(groupIds);
    Map<UUID, Set<UUID>> grantedByGroup = new HashMap<>();
    for (AssetGrant grant : grantRepository.findActiveGroupGrants(assetType, organizationId, now)) {
      if (deactivated.contains(grant.getSubjectGroupId())) {
        continue;
      }
      grantedByGroup
          .computeIfAbsent(grant.getSubjectGroupId(), id -> new HashSet<>())
          .add(grant.getAssetId());
    }
    Map<UUID, Integer> counts = new HashMap<>();
    for (UUID groupId : groupIds) {
      Set<UUID> readable = new HashSet<>(allAccounts);
      readable.addAll(grantedByGroup.getOrDefault(groupId, Set.of()));
      counts.put(groupId, readable.size());
    }
    return counts;
  }

  /**
   * Whether {@code userId} holds {@link AssetRole#OWNER} on a basis they did not create themselves:
   * an unexpired {@code OWNER} grant somebody else issued (changers count as issuers, {@link
   * AssetGrant#updateRole}), or a self-issued one while being the named owner - never via the
   * administrative floor.
   *
   * @param groupIds the caller's groups exactly as used to decide {@code namedOwner}, so a stale
   *     {@code namedOwner} cannot pair with a fresh reach and fail open.
   */
  public boolean holdsIndependentOwnerRole(
      AssetType assetType, UUID assetId, UUID userId, Set<UUID> groupIds, boolean namedOwner) {
    Instant now = Instant.now(clock);
    return cachedGrants(assetType, assetId).stream()
        .filter(grant -> !grant.isExpired(now))
        .filter(grant -> grant.getRole() == AssetRole.OWNER)
        .filter(grant -> reaches(grant, userId, groupIds))
        .anyMatch(grant -> namedOwner || !userId.equals(grant.getGrantedByUserId()));
  }

  /**
   * Every way {@code userId} reaches the asset right now, as one {@link AccessPath} each - the
   * Herleitung of this formula (ADR-0036 Entscheidung 9). A group grant carries the group's
   * attribution - its name, origin and maintaining mechanism - but never a member; a grant to "Alle
   * Beschaeftigten" keeps the basis {@code ORGANIZATION_WIDE} the Herleitung has always used for
   * it.
   */
  public List<AccessPath> accessPaths(AssetType assetType, UUID assetId, UUID userId) {
    Instant now = Instant.now(clock);
    Set<UUID> groupIds = membershipResolver.groupIdsForUser(userId);
    List<AssetGrant> reaching =
        cachedGrants(assetType, assetId).stream()
            .filter(grant -> !grant.isExpired(now))
            .filter(grant -> reaches(grant, userId, groupIds))
            .toList();
    Map<UUID, GroupAttribution> attributions =
        groupDirectory.attributionsById(
            reaching.stream()
                .map(AssetGrant::getSubjectGroupId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet()));

    List<AccessPath> paths = new ArrayList<>(reaching.size());
    for (AssetGrant grant : reaching) {
      paths.add(
          AccessPath.ofAsset(
              basisOf(grant.getSubjectType()),
              grant.getRole(),
              grant.getCreatedAt(),
              grant.getSubjectType() == AssetGrantSubjectType.GROUP
                  ? attributions.get(grant.getSubjectGroupId())
                  : null));
    }
    return List.copyOf(paths);
  }

  /**
   * Evicts the cached grant list for an asset, called after commit (or rollback) whenever one of
   * its grants changes - see {@code AssetGrantService#invalidateAfterCommit} for why "after commit"
   * rather than inline.
   */
  public void invalidateAsset(AssetType assetType, UUID assetId) {
    grantsByAsset.invalidate(new AssetKey(assetType, assetId));
  }

  /** The groups {@code userId} belongs to - the one derivation every caller shares. */
  public Set<UUID> groupIdsForUser(UUID userId) {
    return membershipResolver.groupIdsForUser(userId);
  }

  /**
   * How far each of {@code assetIds} reaches right now - the figures an overview turns into its
   * reach badge. Every requested id gets an entry, including one no grant reaches.
   */
  public Map<UUID, AssetReach> reachByAsset(AssetType assetType, Set<UUID> assetIds) {
    Map<UUID, AssetReach> reach = new HashMap<>();
    for (UUID assetId : assetIds) {
      reach.put(assetId, AssetReach.NONE);
    }
    if (assetIds.isEmpty()) {
      return reach;
    }
    for (Object[] row :
        grantRepository.countActiveGrantsBySubjectType(assetType, assetIds, Instant.now(clock))) {
      UUID assetId = (UUID) row[0];
      AssetGrantSubjectType subjectType = (AssetGrantSubjectType) row[1];
      int count = ((Number) row[2]).intValue();
      reach.computeIfPresent(assetId, (id, current) -> current.plus(subjectType, count));
    }
    return reach;
  }

  /** The Herleitungsgrund a grant of this subject kind carries. */
  private static AccessBasis basisOf(AssetGrantSubjectType subjectType) {
    return switch (subjectType) {
      case USER -> AccessBasis.DIRECT_GRANT;
      case GROUP -> AccessBasis.GROUP_GRANT;
      case ALL_ACCOUNTS -> AccessBasis.ORGANIZATION_WIDE;
    };
  }

  private Set<UUID> allAccountsAssetIds(AssetType assetType, UUID organizationId, Instant now) {
    return new HashSet<>(
        grantRepository.findAssetIdsGrantedToAllAccounts(assetType, organizationId, now));
  }

  private List<AssetGrant> cachedGrants(AssetType assetType, UUID assetId) {
    return grantsByAsset.get(
        new AssetKey(assetType, assetId),
        key -> grantRepository.findByAssetTypeAndAssetId(key.assetType(), key.assetId()));
  }

  /**
   * The single rights-resolution formula both {@link #effectiveRole} and {@link #effectiveRoles}
   * apply, over two different grant sources (a single cached asset's grants vs. a batch-loaded map
   * across many), so the formula itself cannot drift between the two call sites. Highest role among
   * every non-expired grant in {@code grants} that reaches {@code userId} - directly, via one of
   * {@code groupIds}, or as one of all accounts.
   */
  private static AssetRole bestRole(
      Collection<AssetGrant> grants, UUID userId, Set<UUID> groupIds, Instant now) {
    AssetRole best = null;
    for (AssetGrant grant : grants) {
      if (grant.isExpired(now)) {
        continue;
      }
      if (reaches(grant, userId, groupIds) && (best == null || grant.getRole().atLeast(best))) {
        best = grant.getRole();
      }
    }
    return best;
  }

  /**
   * Whether {@code grant} reaches {@code userId} - directly, via one of {@code groupIds}, or
   * because it reaches every account. The {@code ALL_ACCOUNTS} branch is the one special case the
   * formula keeps, and it stands here alone (ADR-0037, Entscheidung 1); the organization boundary
   * behind it is the one every caller already applies by reading the grants of an asset of that
   * organization.
   */
  private static boolean reaches(AssetGrant grant, UUID userId, Set<UUID> groupIds) {
    return switch (grant.getSubjectType()) {
      case USER -> grant.getSubjectUserId().equals(userId);
      case GROUP -> groupIds.contains(grant.getSubjectGroupId());
      case ALL_ACCOUNTS -> true;
    };
  }

  @Override
  public Map<String, Cache<?, ?>> meteredCaches() {
    return Map.of("asset_grants", grantsByAsset.statistics());
  }
}
