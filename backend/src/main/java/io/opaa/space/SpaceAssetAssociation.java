package io.opaa.space;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A pure-curation association between a {@link Space} and an asset of any type, named by its id on
 * the asset shell. It grants nothing: {@code AssetAccessService#readableAssetIds} never consults
 * this table.
 */
@Entity
@Table(name = "space_asset_associations")
public class SpaceAssetAssociation {

  @Id private UUID id;

  @Column(name = "space_id", nullable = false)
  private UUID spaceId;

  @Column(name = "asset_id", nullable = false)
  private UUID assetId;

  @Column(name = "organization_id", nullable = false)
  private UUID organizationId;

  @Column(name = "created_by_user_id", nullable = false)
  private UUID createdByUserId;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  protected SpaceAssetAssociation() {}

  public SpaceAssetAssociation(
      UUID spaceId, UUID assetId, UUID organizationId, UUID createdByUserId) {
    this.id = UUID.randomUUID();
    this.spaceId = spaceId;
    this.assetId = assetId;
    this.organizationId = organizationId;
    this.createdByUserId = createdByUserId;
  }

  @PrePersist
  void onCreate() {
    this.createdAt = Instant.now();
  }

  public UUID getId() {
    return id;
  }

  public UUID getSpaceId() {
    return spaceId;
  }

  public UUID getAssetId() {
    return assetId;
  }

  public UUID getOrganizationId() {
    return organizationId;
  }

  public UUID getCreatedByUserId() {
    return createdByUserId;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
