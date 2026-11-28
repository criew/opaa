package io.opaa.permission;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The rows one transfer would move, read once after the work limit was checked by counts. {@code
 * grants} includes expired rows: they are ended but not granted to the target.
 */
record PermissionTransferSnapshot(
    List<AssetGrant> grants,
    List<GroupSpaceMembershipRef> spaceMemberships,
    List<CapabilityGrant> capabilities,
    Map<AssetType, List<UUID>> ownedAssets,
    List<UUID> stewardedGroups) {

  /** The rows the operation touches - the figure the work limit is measured against. */
  int workload() {
    return grants.size()
        + spaceMemberships.size()
        + capabilities.size()
        + ownedAssets.values().stream().mapToInt(List::size).sum()
        + stewardedGroups.size();
  }
}
