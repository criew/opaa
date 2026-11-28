package io.opaa.directory.sync;

import io.opaa.api.types.DirectorySyncOutcome;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

/**
 * Persists the outcome of a directory synchronisation run. Called only from {@link
 * DirectorySyncService}, which is itself not transactional and calls this only once {@link
 * DirectorySyncPlanExecutor}'s transaction has ended - so there is never an ambient transaction to
 * consider here. A failed apply arrives here only as {@code FAILED}, after its transaction rolled
 * back, so no {@code APPLIED} is recorded for a run that did not apply.
 */
@Service
public class DirectorySyncStatusRecorder {

  private final DirectorySyncStatusRepository statusRepository;

  public DirectorySyncStatusRecorder(DirectorySyncStatusRepository statusRepository) {
    this.statusRepository = statusRepository;
  }

  /**
   * Not {@code @Transactional}: each repository call runs in its own transaction, so the failed
   * insert in {@link #insertOrUpdateOnRaceLost} does not poison a shared one (as {@code
   * UserService#findOrCreateUser}). Concurrent updates of an existing row are last-writer-wins.
   */
  public void record(
      UUID organizationId,
      UUID providerId,
      Instant runAt,
      DirectorySyncOutcome outcome,
      String message,
      double changedFraction) {
    Optional<DirectorySyncStatus> existing =
        statusRepository.findByOrganizationIdAndProviderId(organizationId, providerId);
    if (existing.isPresent()) {
      updateExisting(existing.get(), runAt, outcome, message, changedFraction);
      return;
    }
    insertOrUpdateOnRaceLost(organizationId, providerId, runAt, outcome, message, changedFraction);
  }

  /**
   * Creates the provider's status row; the loser of two concurrent first runs catches the {@link
   * DataIntegrityViolationException} on {@code uk_directory_sync_status_organization_provider} and
   * updates the winner's row instead.
   */
  private void insertOrUpdateOnRaceLost(
      UUID organizationId,
      UUID providerId,
      Instant runAt,
      DirectorySyncOutcome outcome,
      String message,
      double changedFraction) {
    DirectorySyncStatus status = new DirectorySyncStatus(organizationId, providerId);
    status.recordRun(runAt, outcome, message, changedFraction);
    try {
      // saveAndFlush forces the INSERT to execute (and thus to fail, if it must) here, instead of
      // being deferred to a later flush point where the DataIntegrityViolationException could
      // surface somewhere other than this try block.
      statusRepository.saveAndFlush(status);
    } catch (DataIntegrityViolationException raceLost) {
      DirectorySyncStatus winner =
          statusRepository
              .findByOrganizationIdAndProviderId(organizationId, providerId)
              .orElseThrow(() -> raceLost);
      updateExisting(winner, runAt, outcome, message, changedFraction);
    }
  }

  private void updateExisting(
      DirectorySyncStatus status,
      Instant runAt,
      DirectorySyncOutcome outcome,
      String message,
      double changedFraction) {
    status.recordRun(runAt, outcome, message, changedFraction);
    statusRepository.save(status);
  }
}
