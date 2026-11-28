package io.opaa.indexing.filesync;

import java.time.Duration;

/**
 * Bounds of one {@link FileSync}, from the connector's properties.
 *
 * @param maxEntriesPerRun listed entries per run before the run fails visibly
 * @param subtreeMemoryMaxAge how long folder markers may spare a listing; {@code null} for no limit
 */
public record FileSyncSettings(
    long maxFileSizeBytes,
    long maxEntriesPerRun,
    int downloadConcurrency,
    String downloadThreadPrefix,
    Duration subtreeMemoryMaxAge) {

  /** Without a limit on remembered folder markers - for a store that reports none. */
  public FileSyncSettings(
      long maxFileSizeBytes,
      long maxEntriesPerRun,
      int downloadConcurrency,
      String downloadThreadPrefix) {
    this(maxFileSizeBytes, maxEntriesPerRun, downloadConcurrency, downloadThreadPrefix, null);
  }
}
