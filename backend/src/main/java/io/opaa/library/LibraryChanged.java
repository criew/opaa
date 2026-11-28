package io.opaa.library;

import io.opaa.api.types.AuditEventType;
import io.opaa.knowledge.KnowledgeLibrary;
import java.util.Map;
import java.util.UUID;

/**
 * Domain event for a change of the library's Fremdzugangsfreigabe: {@link
 * PermissionHistoryListener} writes the reach interval, {@link AuditListener} the audit entry.
 * Published synchronously in the publisher's transaction, so both roll back with it; {@link Cause}
 * carries the {@link AuditEventType}.
 */
public record LibraryChanged(
    KnowledgeLibrary library,
    Cause cause,
    UUID actorUserId,
    Map<String, Object> auditBefore,
    Map<String, Object> auditAfter) {

  public enum Cause {
    EXTERNAL_ACCESS_CHANGED(AuditEventType.ASSET_EXTERNAL_ACCESS_CHANGED);

    private final AuditEventType auditEventType;

    Cause(AuditEventType auditEventType) {
      this.auditEventType = auditEventType;
    }

    public AuditEventType auditEventType() {
      return auditEventType;
    }
  }
}
