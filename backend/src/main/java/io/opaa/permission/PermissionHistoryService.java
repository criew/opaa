package io.opaa.permission;

import io.opaa.api.types.AssetGrantSubjectType;
import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Records and reconstructs the history of {@link AssetGrant}s (ADR-0037), group memberships and
 * {@link CapabilityGrant}s as half-open intervals (ADR-0016), in the caller's transaction. Interval
 * contract (ADR-0032): boundaries from {@link PermissionHistoryClock}, state intervals never empty
 * and gapless; zero-length rows are only event markers, never reconstructed; partial unique indexes
 * on open rows prevent interleaved chains. Delete paths close every open interval (no foreign key).
 */
@Service
public class PermissionHistoryService {

  private final AssetGrantHistoryRepository grantHistoryRepository;
  private final GroupMembershipHistoryRepository membershipHistoryRepository;
  private final CapabilityGrantHistoryRepository capabilityHistoryRepository;
  private final PermissionHistoryClock clock;

  PermissionHistoryService(
      AssetGrantHistoryRepository grantHistoryRepository,
      GroupMembershipHistoryRepository membershipHistoryRepository,
      CapabilityGrantHistoryRepository capabilityHistoryRepository,
      PermissionHistoryClock clock) {
    this.grantHistoryRepository = grantHistoryRepository;
    this.membershipHistoryRepository = membershipHistoryRepository;
    this.capabilityHistoryRepository = capabilityHistoryRepository;
    this.clock = clock;
  }

  // -------------------------------------------------------------------------------------------
  // Asset grants
  // -------------------------------------------------------------------------------------------

  /** Opens the first interval for a newly created {@link AssetGrant}. */
  public void recordGrantCreated(AssetGrant grant, UUID actorUserId) {
    grantHistoryRepository.save(
        AssetGrantHistory.open(
            grant, AssetGrantHistoryCause.GRANTED, actorUserId, clock.nextBoundary()));
  }

  /**
   * Closes the currently open interval for {@code grant} (which must already reflect the *new*
   * role/expiresAt - callers apply the change to the entity first) and opens a new one with those
   * new values. If no open interval is found (a grant that predates this table), the closing step
   * is a no-op and only the new interval is written - the history is deliberately incomplete for
   * grants that existed before this feature, not broken by it.
   */
  public void recordGrantRoleChanged(AssetGrant grant, UUID actorUserId) {
    Instant now = clock.nextBoundary();
    closeOpenGrantInterval(grant, now);
    grantHistoryRepository.save(
        AssetGrantHistory.open(grant, AssetGrantHistoryCause.ROLE_CHANGED, actorUserId, now));
  }

  /**
   * Closes the currently open interval for a revoked {@code grant} (keeping its own recorded cause,
   * e.g. {@code GRANTED}, unchanged) and additionally writes a zero-length {@link
   * AssetGrantHistory#terminal} marker with {@link AssetGrantHistoryCause#REVOKED} - see that
   * factory's Javadoc for why the revocation needs its own row. Call before the grant itself is
   * deleted; {@code grant} must still carry its last-active role/expiresAt.
   */
  public void recordGrantRevoked(AssetGrant grant, UUID actorUserId) {
    Instant now = clock.nextBoundary();
    closeOpenGrantInterval(grant, now);
    grantHistoryRepository.save(
        AssetGrantHistory.terminal(grant, AssetGrantHistoryCause.REVOKED, actorUserId, now));
  }

  /**
   * The asset-deletion counterpart of {@link #recordGrantRevoked} - same closing/marker mechanics,
   * cause {@link AssetGrantHistoryCause#ASSET_DELETED} instead of {@code REVOKED}. Call once per
   * live grant on the asset, before the asset itself is deleted: {@code asset_id} carries no
   * foreign key, so an asset deletion never closes these intervals on its own, leaving a deleted
   * asset's grants looking "currently readable".
   */
  public void recordGrantClosedByAssetDeletion(AssetGrant grant, UUID actorUserId) {
    Instant now = clock.nextBoundary();
    closeOpenGrantInterval(grant, now);
    grantHistoryRepository.save(
        AssetGrantHistory.terminal(grant, AssetGrantHistoryCause.ASSET_DELETED, actorUserId, now));
  }

  /**
   * The source's side of a transfer (ADR-0036 Entscheidung 10): closes the open interval at {@code
   * at} and writes the {@link AssetGrantHistoryCause#TRANSFERRED_OUT} marker carrying {@code
   * transferId}. Call before the source grant row is deleted, with the boundary the whole transfer
   * shares - both sides must name the same instant, so the Stichtagsauskunft shows exactly one
   * subject on every day.
   */
  public void recordGrantTransferredOut(
      AssetGrant grant, UUID actorUserId, UUID transferId, Instant at) {
    closeOpenGrantInterval(grant, at);
    AssetGrantHistory marker =
        AssetGrantHistory.terminal(grant, AssetGrantHistoryCause.TRANSFERRED_OUT, actorUserId, at);
    marker.belongsToTransfer(transferId);
    grantHistoryRepository.save(marker);
  }

  /**
   * The target's side of {@link #recordGrantTransferredOut}: closes the target's interval on the
   * asset and opens the one it holds from then on; {@code grant} must carry the post-transfer
   * values. A second call for the same chain at the same boundary corrects the just-opened interval
   * instead of leaving an empty one.
   */
  public void recordGrantTransferredIn(
      AssetGrant grant, UUID actorUserId, UUID transferId, Instant at) {
    Optional<AssetGrantHistory> open = openGrantInterval(grant);
    if (open.isPresent() && at.equals(open.get().getValidFrom())) {
      AssetGrantHistory current = open.get();
      current.correctTo(grant);
      grantHistoryRepository.saveAndFlush(current);
      return;
    }
    closeOpenGrantInterval(grant, at);
    AssetGrantHistory opened =
        AssetGrantHistory.open(grant, AssetGrantHistoryCause.TRANSFERRED_IN, actorUserId, at);
    opened.belongsToTransfer(transferId);
    grantHistoryRepository.save(opened);
  }

  /**
   * Closes the open interval, if any, with {@code saveAndFlush}: Hibernate flushes inserts before
   * updates, which would otherwise violate the "at most one open interval" unique index.
   */
  private void closeOpenGrantInterval(AssetGrant grant, Instant now) {
    openGrantInterval(grant)
        .ifPresent(
            interval -> {
              interval.close(now);
              grantHistoryRepository.saveAndFlush(interval);
            });
  }

  /** The interval the subject currently holds on this asset, if any. */
  private Optional<AssetGrantHistory> openGrantInterval(AssetGrant grant) {
    return switch (grant.getSubjectType()) {
      case USER ->
          grantHistoryRepository
              .findByAssetTypeAndAssetIdAndSubjectTypeAndSubjectUserIdAndValidToIsNull(
                  grant.getAssetType(),
                  grant.getAssetId(),
                  AssetGrantSubjectType.USER,
                  grant.getSubjectUserId());
      case GROUP ->
          grantHistoryRepository
              .findByAssetTypeAndAssetIdAndSubjectTypeAndSubjectGroupIdAndValidToIsNull(
                  grant.getAssetType(),
                  grant.getAssetId(),
                  AssetGrantSubjectType.GROUP,
                  grant.getSubjectGroupId());
      case ALL_ACCOUNTS ->
          grantHistoryRepository.findByAssetTypeAndAssetIdAndSubjectTypeAndValidToIsNull(
              grant.getAssetType(), grant.getAssetId(), AssetGrantSubjectType.ALL_ACCOUNTS);
    };
  }

  // -------------------------------------------------------------------------------------------
  // Group memberships
  // -------------------------------------------------------------------------------------------

  public void recordMembershipAdded(
      UUID groupId,
      UUID organizationId,
      UUID userId,
      GroupMembershipHistoryCause cause,
      UUID actorUserId) {
    membershipHistoryRepository.save(
        new GroupMembershipHistory(
            groupId, organizationId, userId, cause, actorUserId, clock.nextBoundary()));
  }

  /**
   * Closes the open membership interval (keeping its cause) and writes a {@link
   * GroupMembershipHistory#terminal} marker with {@code cause}, which must be a closing cause
   * ({@code REMOVED}, {@code DIRECTORY_SYNC_REMOVED}, {@code IDENTITY_PROVIDER_REMOVED}, {@code
   * GROUP_DELETED} or {@code GROUP_DEACTIVATED}).
   */
  public void recordMembershipRemoved(
      UUID groupId,
      UUID organizationId,
      UUID userId,
      GroupMembershipHistoryCause cause,
      UUID actorUserId) {
    Instant now = clock.nextBoundary();
    membershipHistoryRepository
        .findByGroupIdAndUserIdAndValidToIsNull(groupId, userId)
        .ifPresent(
            interval -> {
              interval.close(now);
              membershipHistoryRepository.saveAndFlush(interval);
            });
    membershipHistoryRepository.save(
        GroupMembershipHistory.terminal(groupId, organizationId, userId, cause, actorUserId, now));
  }

  // -------------------------------------------------------------------------------------------
  // Capabilities
  // -------------------------------------------------------------------------------------------

  /** Opens the first interval for a newly granted {@link CapabilityGrant}. */
  public void recordCapabilityGranted(CapabilityGrant grant, UUID actorUserId) {
    capabilityHistoryRepository.save(
        CapabilityGrantHistory.open(
            grant, CapabilityGrantHistoryCause.GRANTED, actorUserId, clock.nextBoundary()));
  }

  /**
   * Closes the currently open interval of a withdrawn {@code grant} (keeping its own recorded
   * cause, e.g. {@code DELIVERED}, unchanged) and additionally writes a zero-length {@link
   * CapabilityGrantHistory#terminal} marker with {@link CapabilityGrantHistoryCause#REVOKED}. Call
   * before the grant row itself is deleted.
   */
  public void recordCapabilityRevoked(CapabilityGrant grant, UUID actorUserId) {
    Instant now = clock.nextBoundary();
    closeOpenCapabilityInterval(grant, now);
    capabilityHistoryRepository.save(
        CapabilityGrantHistory.terminal(
            grant, CapabilityGrantHistoryCause.REVOKED, actorUserId, now));
  }

  /**
   * The capability counterpart of {@link #recordGrantTransferredOut} - same contract, same shared
   * boundary. Call before the source's grant row is deleted.
   */
  public void recordCapabilityTransferredOut(
      CapabilityGrant grant, UUID actorUserId, UUID transferId, Instant at) {
    closeOpenCapabilityInterval(grant, at);
    CapabilityGrantHistory marker =
        CapabilityGrantHistory.terminal(
            grant, CapabilityGrantHistoryCause.TRANSFERRED_OUT, actorUserId, at);
    marker.belongsToTransfer(transferId);
    capabilityHistoryRepository.save(marker);
  }

  /** The capability counterpart of {@link #recordGrantTransferredIn}. */
  public void recordCapabilityTransferredIn(
      CapabilityGrant grant, UUID actorUserId, UUID transferId, Instant at) {
    closeOpenCapabilityInterval(grant, at);
    CapabilityGrantHistory opened =
        CapabilityGrantHistory.open(
            grant, CapabilityGrantHistoryCause.TRANSFERRED_IN, actorUserId, at);
    opened.belongsToTransfer(transferId);
    capabilityHistoryRepository.save(opened);
  }

  /** Flushes for the same reason {@link #closeOpenGrantInterval} does. */
  private void closeOpenCapabilityInterval(CapabilityGrant grant, Instant now) {
    var open =
        capabilityHistoryRepository.findOpenInterval(
            grant.getOrganizationId(),
            grant.getCapability(),
            grant.getScope(),
            grant.getSubjectType(),
            grant.getSubjectId());
    open.ifPresent(
        interval -> {
          interval.close(now);
          capabilityHistoryRepository.saveAndFlush(interval);
        });
  }

  // -------------------------------------------------------------------------------------------
  // Reconstruction
  // -------------------------------------------------------------------------------------------

  /**
   * Every asset id of {@code assetType} a grant covered at {@code asOf} for {@code userId} - the
   * formula of {@link AssetAccessService#readableAssetIds} against the history tables. Before
   * {@link PermissionHistoryRetentionService#retentionCutoff()} the answer is empty,
   * indistinguishable from "no access"; callers must compare {@code asOf} with the cutoff first.
   */
  @Transactional(readOnly = true)
  public Set<UUID> readableAssetIdsAsOf(
      AssetType assetType, UUID userId, UUID organizationId, Instant asOf) {
    Set<UUID> readable =
        new HashSet<>(
            grantHistoryRepository.findReadableAssetIdsByDirectGrantAsOf(
                assetType, userId, organizationId, asOf));

    Set<UUID> groupIds =
        membershipHistoryRepository.findGroupIdsByUserIdAsOf(userId, organizationId, asOf);
    if (!groupIds.isEmpty()) {
      readable.addAll(
          grantHistoryRepository.findReadableAssetIdsByGroupGrantAsOf(
              assetType, groupIds, organizationId, asOf));
    }
    readable.addAll(
        grantHistoryRepository.findReadableAssetIdsByAllAccountsGrantAsOf(
            assetType, organizationId, asOf));
    return readable;
  }

  /**
   * Every grant state interval on one asset overlapping {@code [from, to)} - the object entry of
   * the Stichtagsauskunft (ADR-0036 Entscheidung 8), and the inverse of {@link
   * #readableAssetIdsAsOf}: that one asks "what did this person reach", this one "who reached this
   * object". Deliberately without an own person filter, which is what keeps it free of a Vollmacht.
   * The same retention caveat holds: what is no longer on record is simply absent.
   */
  @Transactional(readOnly = true)
  public List<AssetGrantHistory> assetGrantIntervalsBetween(
      AssetType assetType, UUID assetId, UUID organizationId, Instant from, Instant to, int limit) {
    return grantHistoryRepository.findAssetIntervalsOverlapping(
        assetType, assetId, organizationId, from, to, PageRequest.ofSize(limit));
  }

  /** The group-membership intervals overlapping {@code [from, to)}; empty input, empty answer. */
  @Transactional(readOnly = true)
  public List<GroupMembershipHistory> groupMembershipIntervalsBetween(
      Collection<UUID> groupIds, UUID organizationId, Instant from, Instant to, int limit) {
    return groupIds.isEmpty()
        ? List.of()
        : membershipHistoryRepository.findGroupIntervalsOverlapping(
            groupIds, organizationId, from, to, PageRequest.ofSize(limit));
  }
}
