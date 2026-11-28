package io.opaa.permission;

import java.util.UUID;

/**
 * Ends the open succession record of one object and names who ended it (ADR-0036 Entscheidung 6),
 * called by an operation that knows its actor. An operation that did not end the state leaves the
 * record alone, so the age shown is not restarted.
 */
public interface SuccessionCaseCloser {

  void closeForAsset(AssetType assetType, UUID assetId, UUID endedByUserId);

  void closeForGroup(UUID groupId, UUID endedByUserId);
}
