package io.opaa.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * The separately held mapping from a person's pseudonym id to their real {@code user_id}; {@code
 * audit_log} carries only the pseudonym. The row is deleted with the account via an {@code ON
 * DELETE CASCADE} foreign key, without touching any {@link AuditLogEntry}. Rows are only created by
 * {@link AuditActorPseudonymRepository#insertIfAbsent}, hence no public constructor.
 */
@Entity
@Table(name = "audit_actor_pseudonyms")
public class AuditActorPseudonym {

  @Id
  @Column(name = "pseudonym_id")
  private UUID pseudonymId;

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "organization_id", nullable = false)
  private UUID organizationId;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  protected AuditActorPseudonym() {}

  public UUID getPseudonymId() {
    return pseudonymId;
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getOrganizationId() {
    return organizationId;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
