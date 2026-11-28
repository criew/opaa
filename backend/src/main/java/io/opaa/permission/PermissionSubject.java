package io.opaa.permission;

import io.opaa.api.types.PermissionSubjectType;
import io.opaa.audit.AuditEventRecorder;
import java.util.Objects;
import java.util.UUID;

/**
 * A permission entry references a user or a group, never both. Carries {@code organizationId} so
 * {@link GroupMembershipResolver#resolveUserIds} enforces the organization boundary itself.
 */
public record PermissionSubject(PermissionSubjectType type, UUID id, UUID organizationId) {

  public PermissionSubject {
    Objects.requireNonNull(type, "type must not be null");
    Objects.requireNonNull(id, "id must not be null");
    Objects.requireNonNull(organizationId, "organizationId must not be null");
  }

  public static PermissionSubject user(UUID userId, UUID organizationId) {
    return new PermissionSubject(PermissionSubjectType.USER, userId, organizationId);
  }

  public static PermissionSubject group(UUID groupId, UUID organizationId) {
    return new PermissionSubject(PermissionSubjectType.GROUP, groupId, organizationId);
  }

  /**
   * How the audit log names this subject: a group by its id, a person by their audit pseudonym
   * ({@link AuditEventRecorder#pseudonymFor}), never by the account id - which next to the
   * pseudonym in the same row would undo it.
   */
  public UUID auditRef(AuditEventRecorder audit) {
    return type == PermissionSubjectType.GROUP ? id : audit.pseudonymFor(id, organizationId);
  }
}
