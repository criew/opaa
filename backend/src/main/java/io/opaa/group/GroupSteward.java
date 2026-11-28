package io.opaa.group;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A person responsible for an internal group (ADR-0036, Entscheidung 4): maintains members, name,
 * release and protection mark. Always a natural person, never a member by stewardship. No history
 * table (Entscheidungen 4 and 8); appointment and dismissal are audit events. A plain {@code
 * groupId} keeps stewards out of every group fetch.
 */
@Entity
@Table(name = "group_stewards")
public class GroupSteward {

  @Id private UUID id;

  @Column(name = "group_id", nullable = false, updatable = false)
  private UUID groupId;

  @Column(name = "user_id", nullable = false, updatable = false)
  private UUID userId;

  @Column(name = "organization_id", nullable = false, updatable = false)
  private UUID organizationId;

  @Column(name = "appointed_by_user_id", updatable = false)
  private UUID appointedByUserId;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  protected GroupSteward() {}

  public GroupSteward(UUID groupId, UUID userId, UUID organizationId, UUID appointedByUserId) {
    this.id = UUID.randomUUID();
    this.groupId = groupId;
    this.userId = userId;
    this.organizationId = organizationId;
    this.appointedByUserId = appointedByUserId;
  }

  @PrePersist
  void onCreate() {
    this.createdAt = Instant.now();
  }

  public UUID getId() {
    return id;
  }

  public UUID getGroupId() {
    return groupId;
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getOrganizationId() {
    return organizationId;
  }

  public UUID getAppointedByUserId() {
    return appointedByUserId;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
