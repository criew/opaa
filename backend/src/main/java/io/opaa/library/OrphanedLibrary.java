package io.opaa.library;

import java.util.List;
import java.util.UUID;

/**
 * One storage area no library row belongs to any more, with the orphaned originals it still holds.
 *
 * @param orphans the listed orphans, capped across the whole report
 * @param orphanCount all orphans of the area, listed or not; {@code totalSize} likewise
 */
public record OrphanedLibrary(
    UUID libraryId,
    List<OrphanedOriginal> orphans,
    int orphanCount,
    int scannedCount,
    int withinGracePeriodCount,
    long totalSize) {

  public OrphanedLibrary {
    orphans = List.copyOf(orphans);
  }

  /** Whether more orphans exist here than {@link #orphans} lists. */
  public boolean isTruncated() {
    return orphanCount > orphans.size();
  }
}
