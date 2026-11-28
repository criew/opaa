package io.opaa.permission;

import io.opaa.common.Sha256;
import java.util.ArrayList;
import java.util.List;

/**
 * The print of a previewed transfer (ADR-0036 Entscheidung 10): every row the operation would move
 * in canonical, order-independent form, including roles and expiries, so any change between preview
 * and confirmation yields a different print.
 */
final class PermissionTransferFingerprint {

  private PermissionTransferFingerprint() {}

  /** Separator that cannot occur in a uuid, a role name or an instant. */
  private static final String SEPARATOR = "\u001f";

  static String of(PermissionTransferSnapshot snapshot) {
    List<String> lines = new ArrayList<>();
    for (AssetGrant grant : snapshot.grants()) {
      lines.add(
          line(
              "grant",
              grant.getAssetType().value(),
              grant.getAssetId().toString(),
              grant.getRole().name(),
              String.valueOf(grant.getExpiresAt())));
    }
    for (GroupSpaceMembershipRef membership : snapshot.spaceMemberships()) {
      lines.add(line("space", membership.spaceId().toString()));
    }
    for (CapabilityGrant capability : snapshot.capabilities()) {
      lines.add(
          capability.getScope() == null
              ? line("capability", capability.getCapability().name())
              : line("capability", capability.getCapability().name(), capability.getScope()));
    }
    snapshot
        .ownedAssets()
        .forEach(
            (assetType, assetIds) -> {
              for (var assetId : assetIds) {
                lines.add(line("owns", assetType.value(), assetId.toString()));
              }
            });
    for (var groupId : snapshot.stewardedGroups()) {
      lines.add(line("stewards", groupId.toString()));
    }
    lines.sort(String::compareTo);
    return sha256(String.join(SEPARATOR, lines));
  }

  private static String line(String kind, String... parts) {
    return kind + SEPARATOR + String.join(SEPARATOR, parts);
  }

  private static String sha256(String value) {
    return Sha256.hex(value);
  }
}
