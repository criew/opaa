package io.opaa.library;

import java.util.List;

/**
 * One report pass of {@link OrphanedOriginalCleanupService}, listing at most {@link
 * OrphanedOriginalCleanupService#MAX_LISTED} orphans.
 *
 * @param referencedCount originals a row points to; zero with stored originals means rows and
 *     storage have lost each other and nothing should be deleted
 */
public record OrphanedOriginalReport(
    List<OrphanedOriginal> orphans,
    int orphanCount,
    int scannedCount,
    int referencedCount,
    int withinGracePeriodCount,
    int minimumAgeMinutes) {

  public OrphanedOriginalReport {
    orphans = List.copyOf(orphans);
  }

  /** Whether more orphans exist than {@link #orphans} lists - a further pass is needed. */
  public boolean isTruncated() {
    return orphanCount > orphans.size();
  }
}
