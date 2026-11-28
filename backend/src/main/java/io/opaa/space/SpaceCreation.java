package io.opaa.space;

import java.util.List;
import java.util.UUID;

/**
 * Parameters for {@link SpaceService#createSpace}. {@code ownerId} {@code null} defaults to the
 * caller; {@code chatAutoCleanup} {@code null} leaves the automatic chat cleanup off.
 *
 * @param assets associated in the same transaction as the space; {@code null} means none
 */
public record SpaceCreation(
    String name,
    String description,
    UUID ownerId,
    List<SpaceMemberSeed> initialMembers,
    List<SpaceAssetSeed> assets,
    Boolean chatAutoCleanup) {

  public SpaceCreation(
      String name,
      String description,
      UUID ownerId,
      List<SpaceMemberSeed> initialMembers,
      List<SpaceAssetSeed> assets) {
    this(name, description, ownerId, initialMembers, assets, null);
  }
}
