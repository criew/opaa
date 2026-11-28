package io.opaa.asset;

import io.opaa.permission.AssetGrant;

/**
 * An {@link AssetGrant} with the subject's and granter's display names ({@link
 * AssetGrantService#toViews}).
 *
 * @param subjectDisplayName {@code null} if the subject no longer exists or is a protected group
 *     (ADR-0036, Entscheidung 9); {@code protectedGroup} tells the two apart.
 * @param grantedByDisplayName who conferred the current role ({@link AssetGrant#updateRole}); {@code
 *     null} without {@code grantedByUserId} or if that user no longer exists.
 * @param activeMemberCount the group's active accounts; {@code null} for a person, "Alle Konten" and a
 *     protected group.
 */
public record AssetGrantView(
    AssetGrant grant,
    String subjectDisplayName,
    String grantedByDisplayName,
    boolean protectedGroup,
    Integer activeMemberCount) {

  /** The label "Alle Konten" carries wherever a grant names its recipient. */
  public static final String ALL_ACCOUNTS_LABEL = "Alle Konten";

  /** A grant to every account - a fixed label, no group size, no protection. */
  public static AssetGrantView ofAllAccounts(AssetGrant grant, String grantedByDisplayName) {
    return new AssetGrantView(grant, ALL_ACCOUNTS_LABEL, grantedByDisplayName, false, null);
  }

  /** A person's grant - no group size, no protection. */
  public static AssetGrantView ofUser(
      AssetGrant grant, String subjectDisplayName, String grantedByDisplayName) {
    return new AssetGrantView(grant, subjectDisplayName, grantedByDisplayName, false, null);
  }

  /** A group's grant; a protected group is named to nobody here and carries no size. */
  public static AssetGrantView ofGroup(
      AssetGrant grant,
      String groupName,
      String grantedByDisplayName,
      boolean protectedGroup,
      Integer activeMemberCount) {
    return new AssetGrantView(
        grant,
        protectedGroup ? null : groupName,
        grantedByDisplayName,
        protectedGroup,
        protectedGroup ? null : activeMemberCount);
  }
}
