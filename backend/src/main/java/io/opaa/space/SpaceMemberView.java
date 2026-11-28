package io.opaa.space;

import io.opaa.permission.GroupAttribution;

/**
 * A space membership with the subject's display name and, for a group, its current size. Domain
 * counterpart of {@code SpaceMemberResponse}.
 *
 * @param displayName null for a protected group, told apart from a vanished group by {@code
 *     protectedGroup}
 * @param activeMemberCount the group's active accounts; null for a person and for a protected group
 */
public record SpaceMemberView(
    SpaceMembership membership,
    String displayName,
    Integer activeMemberCount,
    boolean protectedGroup) {

  /** A person's row - no group size, no protection. */
  public static SpaceMemberView ofUser(SpaceMembership membership, String displayName) {
    return new SpaceMemberView(membership, displayName, null, false);
  }

  /**
   * A group's row. A protected group is named to nobody here and carries no size - there the size
   * is the actual disclosure (ADR-0036, Entscheidung 9); the row itself stays, so an ADMIN can end
   * a membership they cannot see.
   */
  public static SpaceMemberView ofGroup(
      SpaceMembership membership, GroupAttribution group, int activeMemberCount) {
    boolean protectedGroup = group != null && group.protectedGroup();
    return new SpaceMemberView(
        membership,
        protectedGroup ? null : group == null ? null : group.name(),
        protectedGroup ? null : activeMemberCount,
        protectedGroup);
  }
}
