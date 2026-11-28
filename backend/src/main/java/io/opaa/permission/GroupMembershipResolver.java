package io.opaa.permission;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.opaa.account.AccountActivityService;
import io.opaa.auth.UserRepository;
import io.opaa.instance.BusBoundCache;
import io.opaa.instance.InvalidationBus;
import io.opaa.instance.InvalidationSubscriber;
import java.time.Duration;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/**
 * Resolves the groups of a user and the users a {@link PermissionSubject} reaches, via {@link
 * GroupMembershipSource} (ADR-0036, Entscheidung 12). Caffeine-cached; {@code GroupService}
 * invalidates only after commit. Bound to the {@link InvalidationBus} (ADR-0053, Entscheidung 5): a
 * change of {@code groups} or {@code group_memberships} empties it on every instance, and while the
 * bus does not listen it is read past.
 */
@Component
public class GroupMembershipResolver implements InvalidationSubscriber {

  /** The topic the triggers on the group, membership and grant tables announce. */
  public static final String RIGHTS_TOPIC = "rights";

  private final GroupMembershipSource membershipSource;
  private final UserRepository userRepository;
  private final AccountActivityService accountActivity;
  private final ObjectProvider<GroupMembershipChangeListener> changeListeners;
  private final BusBoundCache<UUID, Set<UUID>> groupIdsByUser;

  public GroupMembershipResolver(
      GroupMembershipSource membershipSource,
      UserRepository userRepository,
      AccountActivityService accountActivity,
      ObjectProvider<GroupMembershipChangeListener> changeListeners,
      InvalidationBus bus) {
    this.membershipSource = membershipSource;
    this.userRepository = userRepository;
    this.accountActivity = accountActivity;
    this.changeListeners = changeListeners;
    // A stale entry only ever grants access a moment too long between a completed transaction's
    // invalidation and its next read, never too little - invalidateUser/invalidateUsers below,
    // called post-commit, are the primary correctness mechanism. The time-based expiry is a safety
    // net for eviction paths this class does not yet know about (e.g. a future bulk directory
    // sync).
    Cache<UUID, Set<UUID>> cache =
        Caffeine.newBuilder().maximumSize(50_000).expireAfterWrite(Duration.ofMinutes(10)).build();
    this.groupIdsByUser = new BusBoundCache<>(cache, bus);
  }

  @Override
  public Set<String> invalidationTopics() {
    return Set.of(RIGHTS_TOPIC);
  }

  /** Empties the cache; the change listeners hear of it through their own binding to the bus. */
  @Override
  public void invalidateAll() {
    groupIdsByUser.invalidateAll();
  }

  /**
   * The set of group ids the given user is a direct member of, without the groups deactivated for
   * the time being (ADR-0036, Entscheidung 14) - this method is where a deactivated group stops
   * taking effect for every rights evaluation at once. Cached until invalidated.
   */
  public Set<UUID> groupIdsForUser(UUID userId) {
    return groupIdsByUser.get(userId, membershipSource::findGroupIdsByUserId);
  }

  /** Which of the given groups are deactivated for the time being; empty input, empty answer. */
  public Set<UUID> deactivatedAmong(Collection<UUID> groupIds) {
    return groupIds.isEmpty() ? Set.of() : membershipSource.findDeactivatedGroupIdsIn(groupIds);
  }

  /**
   * The user ids a grant to {@code subject} reaches, always scoped to {@link
   * PermissionSubject#organizationId()}: a group's current members in that organization, or the one
   * user only if they belong to it (else empty). A deactivated group reaches nobody (ADR-0036,
   * Entscheidung 14).
   */
  public Set<UUID> resolveUserIds(PermissionSubject subject) {
    return switch (subject.type()) {
      case USER -> resolveUserSubject(subject);
      case GROUP ->
          membershipSource.findUserIdsByGroupIdAndOrganizationId(
              subject.id(), subject.organizationId());
    };
  }

  /**
   * How many <b>active</b> accounts a grant or space membership to this group reaches (ADR-0036,
   * Entscheidungen 7 and 9). Locked accounts keep their membership but are not counted; "active" is
   * defined by {@link AccountActivityService}. Counted in the database with the same condition as
   * {@link #activeMemberIds}; a parity test holds both together.
   */
  public int activeMemberCount(UUID groupId, UUID organizationId) {
    return membershipSource.countActiveMembers(groupId, organizationId, accountActivity.now());
  }

  /**
   * The active accounts a group reaches - {@link #activeMemberCount}'s sibling for a caller that
   * has to intersect them with something else (the Mindestgruppengröße counts the members who also
   * reach one space). Same definition of "active", by construction: the count is this set's size,
   * except for a deactivated group, which reaches nobody while it still has members.
   */
  public Set<UUID> activeMemberIds(UUID groupId, UUID organizationId) {
    return accountActivity.activeAmong(
        membershipSource.findUserIdsByGroupIdAndOrganizationId(groupId, organizationId));
  }

  /**
   * One page of those active accounts, ordered by name - the read the grant giver of ADR-0036,
   * Entscheidung 9 gets. Paged and capped in the database rather than in the caller, so the one
   * path that hands out names never loads a whole group; {@link #activeMemberCount} says how far
   * the paging reaches. Same definition of "active" as its siblings above.
   */
  public List<UUID> activeMemberIdsPage(UUID groupId, UUID organizationId, int limit, int offset) {
    return membershipSource.findActiveMemberIdsPage(
        groupId, organizationId, accountActivity.now(), limit, offset);
  }

  private Set<UUID> resolveUserSubject(PermissionSubject subject) {
    // subject.id() rather than the loaded user's own getId(): a repository match by id already
    // guarantees they are equal, and using subject.id() keeps this independent of whichever
    // fields a test double happens to populate on the returned User.
    boolean belongsToOrganization =
        userRepository
            .findById(subject.id())
            .map(user -> user.getOrganizationId().equals(subject.organizationId()))
            .orElse(false);
    return belongsToOrganization ? Set.of(subject.id()) : Set.of();
  }

  /**
   * Evicts the user's cached groups and tells every {@link GroupMembershipChangeListener} - the one
   * place a membership change reaches everything that depends on a person's rights.
   */
  public void invalidateUser(UUID userId) {
    groupIdsByUser.invalidate(userId);
    notifyListeners(Set.of(userId));
  }

  public void invalidateUsers(Collection<UUID> userIds) {
    groupIdsByUser.invalidateAll(userIds);
    notifyListeners(userIds);
  }

  private void notifyListeners(Collection<UUID> userIds) {
    changeListeners.orderedStream().forEach(listener -> listener.onMembershipChanged(userIds));
  }
}
