package io.opaa.permission;

import io.opaa.api.types.AssetGrantSubjectType;
import io.opaa.api.types.AssetRole;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A half-open interval {@code [validFrom, validTo)} of one state of an {@link AssetGrant}; {@code
 * validTo == null} means right now. Append-only, written only by {@link PermissionHistoryService}.
 * {@link #expiresAt} copies the grant's expiry at opening and does not bound {@link #validTo}; a
 * Stichtag reconstruction checks it separately.
 */
@Entity
@Table(name = "asset_grant_history")
public class AssetGrantHistory {

  @Id private UUID id;

  @Convert(converter = AssetTypeConverter.class)
  @Column(name = "asset_type", nullable = false, length = 30)
  private AssetType assetType;

  @Column(name = "asset_id", nullable = false)
  private UUID assetId;

  @Column(name = "organization_id", nullable = false)
  private UUID organizationId;

  @Enumerated(EnumType.STRING)
  @Column(name = "subject_type", nullable = false, length = 20)
  private AssetGrantSubjectType subjectType;

  @Column(name = "subject_user_id")
  private UUID subjectUserId;

  @Column(name = "subject_group_id")
  private UUID subjectGroupId;

  @Enumerated(EnumType.STRING)
  @Column(name = "role", nullable = false, length = 20)
  private AssetRole role;

  @Column(name = "expires_at")
  private Instant expiresAt;

  @Enumerated(EnumType.STRING)
  @Column(name = "cause", nullable = false, length = 30)
  private AssetGrantHistoryCause cause;

  @Column(name = "actor_user_id")
  private UUID actorUserId;

  @Column(name = "valid_from", nullable = false)
  private Instant validFrom;

  @Column(name = "valid_to")
  private Instant validTo;

  /**
   * The transfer this interval belongs to, {@code null} for every ordinary change. Both sides of a
   * transfer carry the same value and the same boundary instant, so the Stichtagsauskunft shows one
   * subject on every day.
   */
  @Column(name = "transfer_id")
  private UUID transferId;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  protected AssetGrantHistory() {}

  private AssetGrantHistory(
      AssetType assetType,
      UUID assetId,
      UUID organizationId,
      AssetGrantSubjectType subjectType,
      UUID subjectUserId,
      UUID subjectGroupId,
      AssetRole role,
      Instant expiresAt,
      AssetGrantHistoryCause cause,
      UUID actorUserId,
      Instant validFrom) {
    this.id = UUID.randomUUID();
    this.assetType = assetType;
    this.assetId = assetId;
    this.organizationId = organizationId;
    this.subjectType = subjectType;
    this.subjectUserId = subjectUserId;
    this.subjectGroupId = subjectGroupId;
    this.role = role;
    this.expiresAt = expiresAt;
    this.cause = cause;
    this.actorUserId = actorUserId;
    this.validFrom = validFrom;
  }

  /** Opens a new interval for {@code grant} as it stands right now. */
  static AssetGrantHistory open(
      AssetGrant grant, AssetGrantHistoryCause cause, UUID actorUserId, Instant now) {
    return new AssetGrantHistory(
        grant.getAssetType(),
        grant.getAssetId(),
        grant.getOrganizationId(),
        grant.getSubjectType(),
        grant.getSubjectUserId(),
        grant.getSubjectGroupId(),
        grant.getRole(),
        grant.getExpiresAt(),
        cause,
        actorUserId,
        now);
  }

  /**
   * A zero-length marker interval ({@code validFrom == validTo == at}) recording the revocation of
   * {@code grant} with its actor; the closed previous interval keeps its own cause. Never matched
   * by {@link PermissionHistoryService#readableAssetIdsAsOf}'s {@code validFrom <= asOf < validTo}.
   */
  static AssetGrantHistory terminal(
      AssetGrant grant, AssetGrantHistoryCause cause, UUID actorUserId, Instant at) {
    AssetGrantHistory marker = open(grant, cause, actorUserId, at);
    marker.close(at);
    return marker;
  }

  @PrePersist
  void onCreate() {
    this.createdAt = Instant.now();
  }

  /**
   * Corrects an interval that has not lasted an instant yet - the same transfer raising the role it
   * has just written. Closing and reopening it at the same boundary would leave a state interval
   * behind that never held ({@code validFrom == validTo}), which no reconstruction may select and
   * no reader can make sense of.
   */
  void correctTo(AssetGrant grant) {
    this.role = grant.getRole();
    this.expiresAt = grant.getExpiresAt();
  }

  void close(Instant validTo) {
    this.validTo = validTo;
  }

  /** Marks this interval as one side of a transfer - see {@link #transferId}. */
  void belongsToTransfer(UUID transferId) {
    this.transferId = transferId;
  }

  public UUID getTransferId() {
    return transferId;
  }

  public UUID getId() {
    return id;
  }

  public AssetType getAssetType() {
    return assetType;
  }

  public UUID getAssetId() {
    return assetId;
  }

  public UUID getOrganizationId() {
    return organizationId;
  }

  public AssetGrantSubjectType getSubjectType() {
    return subjectType;
  }

  public UUID getSubjectUserId() {
    return subjectUserId;
  }

  public UUID getSubjectGroupId() {
    return subjectGroupId;
  }

  public AssetRole getRole() {
    return role;
  }

  public Instant getExpiresAt() {
    return expiresAt;
  }

  public AssetGrantHistoryCause getCause() {
    return cause;
  }

  public UUID getActorUserId() {
    return actorUserId;
  }

  public Instant getValidFrom() {
    return validFrom;
  }

  public Instant getValidTo() {
    return validTo;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
