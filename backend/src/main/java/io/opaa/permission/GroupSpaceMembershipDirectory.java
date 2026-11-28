package io.opaa.permission;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Where a group is a space member, so {@code io.opaa.group} and {@code io.opaa.directory} can refuse
 * a deletion with a countable 409 and {@link PermissionTransferService} can move those memberships
 * without knowing {@code io.opaa.space} (ADR-0036, Entscheidung 12). Implemented by {@code
 * GroupSpaceMembershipDirectoryAdapter}.
 */
public interface GroupSpaceMembershipDirectory {

  /** The asset type of a space - what a transfer records as the touched object. */
  AssetType spaceAssetType();

  /** How many spaces one group is a member of - the count behind a transfer's work limit. */
  long countSpaceMembershipsOf(UUID groupId);

  /**
   * How many spaces would lose their last capable {@code ADMIN} member if this group stopped acting
   * - Schutzregel 1 of ADR-0036, Entscheidung 6, asked before a deactivation (Entscheidung 14). A
   * space that has no capable {@code ADMIN} already loses none and is not counted.
   */
  long countSpacesRelyingOnGroupAsLastAdmin(UUID groupId);

  /** Every (group, space) pair among {@code groupIds}; an empty list for an empty input. */
  List<GroupSpaceMembershipRef> spaceMembershipsOf(Collection<UUID> groupIds);

  /**
   * Moves every space membership of {@code sourceGroupId} to {@code targetGroupId} and returns the
   * spaces touched. Where the target is already a member, the stronger of the two roles stays and
   * the source's row goes - a transfer never lowers what the target already had. Both sides of
   * every moved membership are historised with {@code at} and {@code transferId}.
   */
  List<UUID> transferSpaceMemberships(
      UUID sourceGroupId, UUID targetGroupId, UUID actorUserId, UUID transferId, Instant at);
}
