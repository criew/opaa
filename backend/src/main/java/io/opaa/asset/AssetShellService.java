package io.opaa.asset;

import io.opaa.api.types.AssetOwnerType;
import io.opaa.api.types.AssetRole;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.permission.AssetGrant;
import io.opaa.permission.AssetGrantRepository;
import io.opaa.permission.AssetOwnershipHistoryService;
import io.opaa.permission.PermissionHistoryService;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

/**
 * Creation and deletion of the asset shell for every type, with audit and history, called inside
 * the type's transaction; owner changes live in {@link AssetShellOwnershipDirectory}. The creator
 * holds {@link AssetRole#OWNER}, an owning group {@link AssetRole#MANAGER}, never {@code OWNER}.
 * Reach (ADR-0037) runs through {@link AssetGrantService}.
 */
@Service
public class AssetShellService {

  private final AssetTypes assetTypes;
  private final AssetGrantService grantService;
  private final AssetGrantRepository grantRepository;
  private final AssetOwnershipHistoryService ownershipHistory;
  private final PermissionHistoryService permissionHistory;
  private final AssetVisibilityHistoryService visibilityHistory;
  private final AuditEventRecorder auditEventRecorder;
  private final ApplicationEventPublisher eventPublisher;

  public AssetShellService(
      AssetTypes assetTypes,
      AssetGrantService grantService,
      AssetGrantRepository grantRepository,
      AssetOwnershipHistoryService ownershipHistory,
      PermissionHistoryService permissionHistory,
      AssetVisibilityHistoryService visibilityHistory,
      AuditEventRecorder auditEventRecorder,
      ApplicationEventPublisher eventPublisher) {
    this.assetTypes = assetTypes;
    this.grantService = grantService;
    this.grantRepository = grantRepository;
    this.ownershipHistory = ownershipHistory;
    this.permissionHistory = permissionHistory;
    this.visibilityHistory = visibilityHistory;
    this.auditEventRecorder = auditEventRecorder;
    this.eventPublisher = eventPublisher;
  }

  /**
   * Records a just-saved asset: the owning group's {@code MANAGER} grant, the ownership interval,
   * the creator's {@code OWNER} grant and, via {@link AssetChanged}, the first reach interval with
   * the creation audit entry. For an owner-only asset the owner must be the creator.
   *
   * @param createdAuditPayload the "after" payload of the creation audit entry, the type's own.
   */
  public void registerCreated(
      Asset asset, UUID creatorUserId, Map<String, Object> createdAuditPayload) {
    assetTypes.require(asset.getAssetType());
    if (asset.isOwnerOnly() && !asset.isOwnedByUser(creatorUserId)) {
      throw new IllegalArgumentException("an owner-only asset is created by its owner");
    }
    asset.recordCreatedBy(creatorUserId);
    if (asset.getOwnerType() == AssetOwnerType.GROUP) {
      grantService.grantAtCreation(
          asset,
          AssetGrant.forGroup(
              asset.getAssetType(),
              asset.getId(),
              asset.getOrganizationId(),
              asset.getOwnerGroupId(),
              AssetRole.MANAGER,
              null,
              creatorUserId),
          creatorUserId);
    }
    ownershipHistory.recordCreated(
        asset.getAssetType(), asset.getId(), asset.ownerSubject(), creatorUserId);
    grantService.grantAtCreation(
        asset,
        AssetGrant.forUser(
            asset.getAssetType(),
            asset.getId(),
            asset.getOrganizationId(),
            creatorUserId,
            AssetRole.OWNER,
            null,
            creatorUserId),
        creatorUserId);
    eventPublisher.publishEvent(
        new AssetChanged(
            asset, AssetChanged.Cause.CREATED, creatorUserId, null, createdAuditPayload));
  }

  /**
   * Closes every open interval of an asset about to be deleted - its grants, its reach and its
   * ownership - each with a marker naming the actor. The histories carry no foreign key on the
   * asset (ADR-0016), so the deletion would close none of them on its own. Call before the delete;
   * the grants themselves go with the asset ({@code fk_asset_grants_asset_organization}).
   */
  public void registerDeleted(Asset asset, UUID actorUserId) {
    for (AssetGrant grant :
        grantRepository.findByAssetTypeAndAssetId(asset.getAssetType(), asset.getId())) {
      permissionHistory.recordGrantClosedByAssetDeletion(grant, actorUserId);
    }
    visibilityHistory.recordClosedByAssetDeletion(asset, actorUserId);
    ownershipHistory.recordAssetDeleted(
        asset.getAssetType(), asset.getId(), asset.ownerSubject(), actorUserId);
    grantService.invalidateAfterCommit(asset.getAssetType(), asset.getId());
  }
}
