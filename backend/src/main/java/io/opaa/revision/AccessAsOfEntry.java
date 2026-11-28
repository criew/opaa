package io.opaa.revision;

import io.opaa.api.types.AccessBasis;
import io.opaa.api.types.AssetRole;
import io.opaa.api.types.SpaceRole;
import java.time.Instant;
import java.util.UUID;

/**
 * One interval of the Stichtagsauskunft, cut to the requested window: who reached the object, on
 * what basis, from when to when. {@code userId} is null for {@link AccessBasis#ORGANIZATION_WIDE};
 * {@code groupName} is null once the group is gone. {@code userName} is filled for the delivered
 * page only ({@link #withUserName}).
 */
public record AccessAsOfEntry(
    AccessBasis basis,
    UUID userId,
    String userName,
    UUID groupId,
    String groupName,
    AssetRole assetRole,
    SpaceRole spaceRole,
    Instant validFrom,
    Instant validTo) {

  /** The same access on the same basis, for a part of its period. */
  AccessAsOfEntry during(Instant from, Instant to) {
    return new AccessAsOfEntry(
        basis, userId, userName, groupId, groupName, assetRole, spaceRole, from, to);
  }

  AccessAsOfEntry withUserName(String resolvedName) {
    return new AccessAsOfEntry(
        basis, userId, resolvedName, groupId, groupName, assetRole, spaceRole, validFrom, validTo);
  }
}
