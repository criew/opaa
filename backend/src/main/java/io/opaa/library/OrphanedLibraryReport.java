package io.opaa.library;

import java.util.List;

/**
 * One pass over an organization's whole storage area: the areas without a library row.
 *
 * @param libraries capped at {@link OrphanedOriginalCleanupService#MAX_LISTED}
 * @param knownLibraryCount areas with a library row; none known means the storage is somebody
 *     else's
 */
public record OrphanedLibraryReport(
    List<OrphanedLibrary> libraries,
    int libraryCount,
    int scannedLibraryCount,
    int knownLibraryCount,
    int minimumAgeMinutes) {

  public OrphanedLibraryReport {
    libraries = List.copyOf(libraries);
  }

  /**
   * Whether this pass left something unlisted - more orphaned storage areas than {@link #libraries}
   * names, or a listed one whose orphans are cut short. A further pass after deleting what is
   * listed is needed either way.
   */
  public boolean isTruncated() {
    return libraryCount > libraries.size()
        || libraries.stream().anyMatch(OrphanedLibrary::isTruncated);
  }
}
