package io.opaa.directory.sync;

import io.opaa.api.types.DirectorySyncOutcome;
import java.time.Instant;
import java.util.List;

/**
 * The outcome of one directory synchronisation run, dry or applied. {@code unmaintainedTokenGroups}
 * names token groups frozen while the directory run is on (ADR-0036, Entscheidung 3). {@code
 * accountLocksWithheld} names administrators not locked because no login-capable one would have
 * remained (Entscheidung 6).
 */
public record SyncReport(
    DirectorySyncOutcome outcome,
    Instant generatedAt,
    List<GroupChange> groupsCreated,
    List<GroupChange> groupsRenamed,
    List<GroupChange> groupsDissolved,
    List<GroupChange> unmaintainedTokenGroups,
    List<MembershipChange> membershipChanges,
    List<UserRef> accountsLocked,
    List<UserRef> accountsUnlocked,
    List<UserRef> accountLocksWithheld,
    int membershipsAdded,
    int membershipsRemoved,
    int unresolvedMemberCount,
    double changedFraction,
    double thresholdFraction,
    String message) {

  /**
   * Every list is empty rather than {@code null}, whatever the source. A report is read back from
   * {@code directory_sync_pending_plans.report}, and a row written before a field existed carries
   * no value for it - the mapper would then read {@code null} where it expects a list.
   */
  public SyncReport {
    groupsCreated = groupsCreated == null ? List.of() : List.copyOf(groupsCreated);
    groupsRenamed = groupsRenamed == null ? List.of() : List.copyOf(groupsRenamed);
    groupsDissolved = groupsDissolved == null ? List.of() : List.copyOf(groupsDissolved);
    unmaintainedTokenGroups =
        unmaintainedTokenGroups == null ? List.of() : List.copyOf(unmaintainedTokenGroups);
    membershipChanges = membershipChanges == null ? List.of() : List.copyOf(membershipChanges);
    accountsLocked = accountsLocked == null ? List.of() : List.copyOf(accountsLocked);
    accountsUnlocked = accountsUnlocked == null ? List.of() : List.copyOf(accountsUnlocked);
    accountLocksWithheld =
        accountLocksWithheld == null ? List.of() : List.copyOf(accountLocksWithheld);
  }
}
