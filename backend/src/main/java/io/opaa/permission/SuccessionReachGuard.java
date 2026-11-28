package io.opaa.permission;

import io.opaa.api.types.SuccessionObjectType;
import java.util.UUID;

/**
 * The rule for an object without a capable responsible party (ADR-0036 Entscheidung 6): its reach is
 * frozen - no new grant, release level, provisioning or space member; nothing is deleted.
 * Implemented by {@code io.opaa.succession}.
 */
public interface SuccessionReachGuard {

  /**
   * Refuses the call with a conflict naming the addressee when this object's succession is open -
   * and does nothing at all otherwise. The message says what holds and who is responsible, so
   * whoever is refused knows where to go rather than only that they may not.
   */
  void requireReachNotFrozen(
      SuccessionObjectType objectType, UUID objectId, String attemptedAction);

  /**
   * The same rule for an asset of the asset shell, whatever its {@link AssetType} - every type is
   * guarded, none is skipped.
   */
  void requireAssetReachNotFrozen(AssetType assetType, UUID assetId, String attemptedAction);
}
