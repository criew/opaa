package io.opaa.indexing.job;

import java.util.List;
import java.util.Optional;

/**
 * Result of {@code DocumentIndexingService#getStatus}: the current or last run, and {@code
 * canSeeErrorDetail} at the {@code MANAGER} bar, as the detail may repeat the source path. {@code
 * unlistedScopeKeys} comes from the last run that assessed its listing.
 */
public record IndexingStatusView(
    Optional<IndexingJob> job,
    boolean canSeeErrorDetail,
    List<String> unlistedScopeKeys,
    Integer textRecognitionPending,
    Integer textRecognitionBlocked) {

  /**
   * A status without text recognition figures: {@code textRecognitionPending} and {@code
   * textRecognitionBlocked} count waiting and locked scans and are {@code null} while text
   * recognition is not in force.
   */
  public IndexingStatusView(
      Optional<IndexingJob> job, boolean canSeeErrorDetail, List<String> unlistedScopeKeys) {
    this(job, canSeeErrorDetail, unlistedScopeKeys, null, null);
  }
}
