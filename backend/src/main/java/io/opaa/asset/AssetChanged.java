package io.opaa.asset;

import java.util.Map;
import java.util.UUID;

/**
 * Domain event of the shell's double bookkeeping: creating an asset writes one {@link
 * AssetVisibilityHistoryService} interval ({@link AssetHistoryListener}) and one audit entry
 * ({@link AssetAuditListener}, the type's {@link AssetTypeDefinition#createdAuditEventType()}).
 * Published only by {@link AssetShellService}, synchronously in its transaction, like {@link
 * AssetGrantChanged}.
 */
public record AssetChanged(
    Asset asset,
    Cause cause,
    UUID actorUserId,
    Map<String, Object> auditBefore,
    Map<String, Object> auditAfter) {

  public enum Cause {
    CREATED
  }
}
