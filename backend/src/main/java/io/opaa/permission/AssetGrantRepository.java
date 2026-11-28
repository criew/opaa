package io.opaa.permission;

import io.opaa.api.types.AssetGrantSubjectType;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AssetGrantRepository extends JpaRepository<AssetGrant, UUID> {

  /** All grants on one asset, used to populate {@link AssetAccessService}'s per-asset cache. */
  List<AssetGrant> findByAssetTypeAndAssetId(AssetType assetType, UUID assetId);

  /**
   * All grants across every one of {@code assetIds} in a single uncached query, for {@link
   * AssetAccessService#effectiveRoles}.
   */
  List<AssetGrant> findByAssetTypeAndAssetIdIn(AssetType assetType, Set<UUID> assetIds);

  /**
   * A namespace for {@link #lockAssetGrantsForMutation}'s Postgres advisory locks. Every namespace
   * in use - this one and those of the other locks - stands in the directory {@code
   * src/test/resources/db/advisory-lock-namespaces.yaml}, which {@code AdvisoryLockNamespaceTest}
   * holds against every lock call of the main code and the migrations.
   */
  int ASSET_GRANT_MUTATION_LOCK_NAMESPACE = 202;

  /**
   * Acquires a transaction-scoped Postgres advisory lock on the asset (namespace {@link
   * #ASSET_GRANT_MUTATION_LOCK_NAMESPACE}, asset type mixed in), serializing every grant mutation
   * on it across instances; must precede {@link #countOtherActiveOwnerGrants}. One advisory lock
   * instead of {@code FOR UPDATE} on all grant rows avoids deadlocks; released at commit or
   * rollback.
   */
  @Query(
      value =
          "SELECT 1 FROM (SELECT pg_advisory_xact_lock("
              + ASSET_GRANT_MUTATION_LOCK_NAMESPACE
              + ", hashtext(:assetType || ':' || CAST(:assetId AS text)))) acquired",
      nativeQuery = true)
  int lockAssetGrantsForMutation(
      @Param("assetType") String assetType, @Param("assetId") UUID assetId);

  /**
   * The number of active {@code OWNER} grants on the asset, excluding {@code excludingGrantId};
   * call only after {@link #lockAssetGrantsForMutation} for the same asset. A grant to all accounts
   * never counts. A scalar query on purpose: an entity read could return stale managed instances
   * from the first-level cache.
   */
  @Query(
      value =
          "SELECT count(*) FROM asset_grants"
              + " WHERE asset_type = :assetType"
              + "   AND asset_id = :assetId"
              + "   AND role = 'OWNER'"
              + "   AND subject_type <> 'ALL_ACCOUNTS'"
              + "   AND (expires_at IS NULL OR expires_at > :now)"
              + "   AND id <> :excludingGrantId",
      nativeQuery = true)
  long countOtherActiveOwnerGrants(
      @Param("assetType") String assetType,
      @Param("assetId") UUID assetId,
      @Param("excludingGrantId") UUID excludingGrantId,
      @Param("now") Instant now);

  Optional<AssetGrant> findByAssetTypeAndAssetIdAndSubjectTypeAndSubjectUserId(
      AssetType assetType, UUID assetId, AssetGrantSubjectType subjectType, UUID subjectUserId);

  Optional<AssetGrant> findByAssetTypeAndAssetIdAndSubjectTypeAndSubjectGroupId(
      AssetType assetType, UUID assetId, AssetGrantSubjectType subjectType, UUID subjectGroupId);

  /**
   * The grant of {@code groupId} on the asset, locked until the caller's transaction ends: a role
   * or expiry computed from it cannot be written back over a change committed meanwhile.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      "SELECT g FROM AssetGrant g WHERE g.assetType = :assetType AND g.assetId = :assetId"
          + " AND g.subjectType = io.opaa.api.types.AssetGrantSubjectType.GROUP"
          + " AND g.subjectGroupId = :groupId")
  Optional<AssetGrant> findGroupGrantForUpdate(
      @Param("assetType") AssetType assetType,
      @Param("assetId") UUID assetId,
      @Param("groupId") UUID groupId);

  /**
   * Every asset id of {@code assetType} the given user can reach via a direct grant, not expired as
   * of {@code now}. Only used as one branch of {@link AssetAccessService#readableAssetIds} -
   * deliberately not cached (unlike the per-asset grant cache used for single-asset checks): the
   * vector search filter must reflect a revoked grant on the very next query, and a single indexed
   * query is simpler and safer than a second cache-invalidation path to keep correct.
   */
  @Query(
      "select g.assetId from AssetGrant g "
          + "where g.assetType = :assetType "
          + "and g.subjectType = io.opaa.api.types.AssetGrantSubjectType.USER "
          + "and g.subjectUserId = :userId and g.organizationId = :organizationId "
          + "and (g.expiresAt is null or g.expiresAt > :now)")
  Set<UUID> findReadableAssetIdsByDirectGrant(
      @Param("assetType") AssetType assetType,
      @Param("userId") UUID userId,
      @Param("organizationId") UUID organizationId,
      @Param("now") Instant now);

  /** The group-grant counterpart of {@link #findReadableAssetIdsByDirectGrant}. */
  @Query(
      "select g.assetId from AssetGrant g "
          + "where g.assetType = :assetType "
          + "and g.subjectType = io.opaa.api.types.AssetGrantSubjectType.GROUP "
          + "and g.subjectGroupId in :groupIds and g.organizationId = :organizationId "
          + "and (g.expiresAt is null or g.expiresAt > :now)")
  Set<UUID> findReadableAssetIdsByGroupGrant(
      @Param("assetType") AssetType assetType,
      @Param("groupIds") Set<UUID> groupIds,
      @Param("organizationId") UUID organizationId,
      @Param("now") Instant now);

  /**
   * Every asset of {@code assetType} in one organization granted to "Alle Konten" - the third way
   * of {@link AssetAccessService#readableAssetIds} (ADR-0037). Bedient vom Teilindex {@code
   * idx_asset_grants_all_accounts}, der den abgelösten {@code idx_assets_organization_wide}
   * ersetzt.
   */
  @Query(
      "select g.assetId from AssetGrant g "
          + "where g.assetType = :assetType "
          + "and g.subjectType = io.opaa.api.types.AssetGrantSubjectType.ALL_ACCOUNTS "
          + "and g.organizationId = :organizationId "
          + "and (g.expiresAt is null or g.expiresAt > :now)")
  Set<UUID> findAssetIdsGrantedToAllAccounts(
      @Param("assetType") AssetType assetType,
      @Param("organizationId") UUID organizationId,
      @Param("now") Instant now);

  /**
   * The one grant to "Alle Konten" on an asset, if there is one - {@code
   * uk_asset_grants_all_accounts} keeps it unique. Named without a subject, unlike its two
   * siblings: this subject names no row.
   */
  Optional<AssetGrant> findByAssetTypeAndAssetIdAndSubjectType(
      AssetType assetType, UUID assetId, AssetGrantSubjectType subjectType);

  /**
   * How many unexpired grants of each subject kind an asset carries - the figures {@code
   * AssetReach} turns into the reach badge of an overview. One grouped read for a whole page
   * instead of one per row.
   */
  @Query(
      "select g.assetId, g.subjectType, count(g) from AssetGrant g "
          + "where g.assetType = :assetType and g.assetId in :assetIds "
          + "and (g.expiresAt is null or g.expiresAt > :now) "
          + "group by g.assetId, g.subjectType")
  List<Object[]> countActiveGrantsBySubjectType(
      @Param("assetType") AssetType assetType,
      @Param("assetIds") Set<UUID> assetIds,
      @Param("now") Instant now);

  /**
   * Every non-expired group grant of one organization on {@code assetType}, for {@link
   * AssetAccessService#readableAssetCountsForGroups} - one query for every profile at once instead
   * of one per profile, which would put a round trip per row onto the administration page's profile
   * picker.
   */
  @Query(
      "select g from AssetGrant g "
          + "where g.assetType = :assetType "
          + "and g.subjectType = io.opaa.api.types.AssetGrantSubjectType.GROUP "
          + "and g.organizationId = :organizationId "
          + "and (g.expiresAt is null or g.expiresAt > :now)")
  List<AssetGrant> findActiveGroupGrants(
      @Param("assetType") AssetType assetType,
      @Param("organizationId") UUID organizationId,
      @Param("now") Instant now);

  /**
   * Whether the group is the subject of any grant, on any asset; lets {@code
   * GroupService#deleteGroup} name the reason instead of hitting the RESTRICT foreign key.
   * Independent of the ownership check in {@link AssetOwnershipDirectory}.
   */
  boolean existsBySubjectGroupId(UUID subjectGroupId);

  /** How many grants one group holds - the count a transfer checks before it loads them. */
  long countBySubjectGroupId(UUID subjectGroupId);

  /**
   * Every grant the given groups hold, expired ones included - what deleting an identity provider
   * counts to decide whether its groups still have an effect (ADR-0036, Entscheidung 2). An expired
   * grant counts too: its row still blocks the RESTRICT key, and it is still a right someone has to
   * decide about.
   */
  List<AssetGrant> findBySubjectGroupIdIn(Collection<UUID> subjectGroupIds);
}
