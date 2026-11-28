package io.opaa.asset;

import io.opaa.api.types.AuditEventType;
import io.opaa.permission.AssetGrant;
import io.opaa.permission.PermissionHistoryService;
import java.util.Map;
import java.util.UUID;

/**
 * Domain event of the {@link AssetGrant} double bookkeeping: every grant change writes one {@link
 * PermissionHistoryService} interval ({@link AssetHistoryListener}) and one audit entry ({@link
 * AssetAuditListener}), never one without the other; writers publish exactly one per change,
 * synchronously in their transaction. {@link Cause} carries its {@link AuditEventType}.
 */
public record AssetGrantChanged(
    Asset asset,
    AssetGrant grant,
    Cause cause,
    UUID actorUserId,
    Map<String, Object> auditBefore,
    Map<String, Object> auditAfter) {

  /** Which history writer runs, paired 1:1 with the audit event type written for it. */
  public enum Cause {
    GRANTED(AuditEventType.ASSET_GRANT_GRANTED),
    ROLE_CHANGED(AuditEventType.ASSET_GRANT_CHANGED),
    REVOKED(AuditEventType.ASSET_GRANT_REVOKED);

    private final AuditEventType auditEventType;

    Cause(AuditEventType auditEventType) {
      this.auditEventType = auditEventType;
    }

    public AuditEventType auditEventType() {
      return auditEventType;
    }
  }
}
