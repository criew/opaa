package io.opaa.permission;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Records the ownership history of an asset as half-open intervals (ADR-0036 Entscheidung 8), with
 * the interval contract and {@link PermissionHistoryClock} of {@link PermissionHistoryService}; the
 * partial unique index {@code uk_asset_ownership_history_open} stops interleaved chains. A transfer
 * closes one interval and opens the next with the actor; no terminal marker except on deletion.
 * Every method runs in the caller's transaction.
 */
@Service
public class AssetOwnershipHistoryService {

  private final AssetOwnershipHistoryRepository repository;
  private final PermissionHistoryClock clock;

  AssetOwnershipHistoryService(
      AssetOwnershipHistoryRepository repository, PermissionHistoryClock clock) {
    this.repository = repository;
    this.clock = clock;
  }

  /** Opens the first interval for a newly created asset. */
  public void recordCreated(
      AssetType assetType, UUID assetId, PermissionSubject owner, UUID actorUserId) {
    repository.save(
        new AssetOwnershipHistory(
            assetType,
            assetId,
            owner.organizationId(),
            owner,
            AssetOwnershipHistoryCause.CREATED,
            actorUserId,
            clock.nextBoundary()));
  }

  /**
   * Closes the open interval and opens the next one for {@code newOwner}. If no open interval is
   * found - an asset created before this table and not covered by the backfill - only the new
   * interval is written; the history is then incomplete for that asset, not broken.
   */
  public void recordTransferred(
      AssetType assetType, UUID assetId, PermissionSubject newOwner, UUID actorUserId) {
    Instant now = clock.nextBoundary();
    closeOpenInterval(assetType, assetId, now);
    repository.save(
        new AssetOwnershipHistory(
            assetType,
            assetId,
            newOwner.organizationId(),
            newOwner,
            AssetOwnershipHistoryCause.TRANSFERRED,
            actorUserId,
            now));
  }

  /**
   * The transfer variant of {@link #recordTransferred} (ADR-0036 Entscheidung 10): the boundary is
   * the one the whole transfer shares rather than a fresh one, and both the closed and the opened
   * interval name the operation. An asset has one owner at a time, so unlike a grant there are no
   * two sides here - one chain, one cause {@link AssetOwnershipHistoryCause#TRANSFERRED}.
   */
  public void recordTransferred(
      AssetType assetType,
      UUID assetId,
      PermissionSubject newOwner,
      UUID actorUserId,
      UUID transferId,
      Instant at) {
    closeOpenInterval(assetType, assetId, at);
    AssetOwnershipHistory opened =
        new AssetOwnershipHistory(
            assetType,
            assetId,
            newOwner.organizationId(),
            newOwner,
            AssetOwnershipHistoryCause.TRANSFERRED,
            actorUserId,
            at);
    opened.belongsToTransfer(transferId);
    repository.save(opened);
  }

  /**
   * Closes the open interval of a deleted asset and writes a zero-length marker naming the actor of
   * the deletion; {@code asset_id} has no foreign key (ADR-0016), so without this call the asset
   * keeps a current owner forever.
   */
  public void recordAssetDeleted(
      AssetType assetType, UUID assetId, PermissionSubject lastOwner, UUID actorUserId) {
    Instant now = clock.nextBoundary();
    closeOpenInterval(assetType, assetId, now);
    AssetOwnershipHistory marker =
        new AssetOwnershipHistory(
            assetType,
            assetId,
            lastOwner.organizationId(),
            lastOwner,
            AssetOwnershipHistoryCause.ASSET_DELETED,
            actorUserId,
            now);
    marker.close(now);
    repository.save(marker);
  }

  /**
   * Every ownership interval of one asset overlapping {@code [from, to)} - read by the
   * Stichtagsauskunft (ADR-0036 Entscheidung 8), scoped to {@code organizationId}. What is no
   * longer on record after the retention period is simply absent.
   */
  @Transactional(readOnly = true)
  public List<AssetOwnershipHistory> ownershipIntervalsBetween(
      AssetType assetType, UUID assetId, UUID organizationId, Instant from, Instant to, int limit) {
    return repository.findAssetIntervalsOverlapping(
        assetType, assetId, organizationId, from, to, PageRequest.ofSize(limit));
  }

  /**
   * Flushes immediately for the same reason {@code PermissionHistoryService#closeOpenGrantInterval}
   * does: Hibernate orders every queued insert before every queued update, so without the flush the
   * next interval's {@code INSERT} would reach Postgres before this {@code UPDATE ... SET valid_to}
   * and transiently violate {@code uk_asset_ownership_history_open}.
   */
  private void closeOpenInterval(AssetType assetType, UUID assetId, Instant now) {
    repository
        .findByAssetTypeAndAssetIdAndValidToIsNull(assetType, assetId)
        .ifPresent(
            interval -> {
              interval.close(now);
              repository.saveAndFlush(interval);
            });
  }
}
