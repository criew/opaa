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
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A grant of an {@link AssetRole} on one asset to a {@link PermissionSubject}; an expired grant
 * grants nothing. The asset is named by {@link AssetType} plus id (ADR-0036, Entscheidung 12),
 * guarded by {@code fk_asset_grants_asset_organization}. {@code chk_asset_grants_subject} enforces
 * that exactly the subject column matching {@link #subjectType} is set, and none for {@link
 * AssetGrantSubjectType#ALL_ACCOUNTS} (ADR-0037).
 */
@Entity
@Table(name = "asset_grants")
public class AssetGrant {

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

  /** Null means the grant never expires. */
  @Column(name = "expires_at")
  private Instant expiresAt;

  @Column(name = "granted_by_user_id")
  private UUID grantedByUserId;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  protected AssetGrant() {}

  private AssetGrant(
      AssetType assetType,
      UUID assetId,
      UUID organizationId,
      AssetGrantSubjectType subjectType,
      UUID subjectUserId,
      UUID subjectGroupId,
      AssetRole role,
      Instant expiresAt,
      UUID grantedByUserId) {
    this.id = UUID.randomUUID();
    this.assetType = assetType;
    this.assetId = assetId;
    this.organizationId = organizationId;
    this.subjectType = subjectType;
    this.subjectUserId = subjectUserId;
    this.subjectGroupId = subjectGroupId;
    this.role = role;
    this.expiresAt = expiresAt;
    this.grantedByUserId = grantedByUserId;
  }

  public static AssetGrant forUser(
      AssetType assetType,
      UUID assetId,
      UUID organizationId,
      UUID subjectUserId,
      AssetRole role,
      Instant expiresAt,
      UUID grantedByUserId) {
    return new AssetGrant(
        assetType,
        assetId,
        organizationId,
        AssetGrantSubjectType.USER,
        subjectUserId,
        null,
        role,
        expiresAt,
        grantedByUserId);
  }

  public static AssetGrant forGroup(
      AssetType assetType,
      UUID assetId,
      UUID organizationId,
      UUID subjectGroupId,
      AssetRole role,
      Instant expiresAt,
      UUID grantedByUserId) {
    return new AssetGrant(
        assetType,
        assetId,
        organizationId,
        AssetGrantSubjectType.GROUP,
        null,
        subjectGroupId,
        role,
        expiresAt,
        grantedByUserId);
  }

  /**
   * A grant to every account of the organization - "Alle Konten". Both subject columns stay empty:
   * the reach is the organization itself.
   */
  public static AssetGrant forAllAccounts(
      AssetType assetType,
      UUID assetId,
      UUID organizationId,
      AssetRole role,
      Instant expiresAt,
      UUID grantedByUserId) {
    return new AssetGrant(
        assetType,
        assetId,
        organizationId,
        AssetGrantSubjectType.ALL_ACCOUNTS,
        null,
        null,
        role,
        expiresAt,
        grantedByUserId);
  }

  @PrePersist
  void onCreate() {
    Instant now = Instant.now();
    this.createdAt = now;
    this.updatedAt = now;
  }

  @PreUpdate
  void onUpdate() {
    this.updatedAt = Instant.now();
  }

  /**
   * Moves this grant to a new role. {@code granted_by_user_id} is rewritten on a role change and on
   * the revival of an expired grant, so {@code AssetAccessService#holdsIndependentOwnerRole} can
   * tell a self-issued {@link AssetRole#OWNER}; extending a running grant keeps the original
   * conferrer.
   *
   * @param now the reference instant deciding whether this grant was expired before the change
   */
  public void updateRole(AssetRole role, Instant expiresAt, UUID grantedByUserId, Instant now) {
    boolean revived = isExpired(now) && (expiresAt == null || !expiresAt.isBefore(now));
    if (role != this.role || revived) {
      this.grantedByUserId = grantedByUserId;
    }
    this.role = role;
    this.expiresAt = expiresAt;
  }

  public boolean isExpired(Instant now) {
    return expiresAt != null && expiresAt.isBefore(now);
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

  /**
   * The subject id regardless of {@link #subjectType}, for callers that only need "who" - {@code
   * null} for {@link AssetGrantSubjectType#ALL_ACCOUNTS}, which names no row.
   */
  public UUID getSubjectId() {
    return switch (subjectType) {
      case USER -> subjectUserId;
      case GROUP -> subjectGroupId;
      case ALL_ACCOUNTS -> null;
    };
  }

  public AssetRole getRole() {
    return role;
  }

  public Instant getExpiresAt() {
    return expiresAt;
  }

  public UUID getGrantedByUserId() {
    return grantedByUserId;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }
}
