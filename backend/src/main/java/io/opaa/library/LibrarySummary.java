package io.opaa.library;

import io.opaa.api.types.AssetRole;
import io.opaa.indexing.job.JobStatus;
import io.opaa.indexing.spi.SourceBlock;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.permission.AssetReach;
import io.opaa.permission.SuccessionFinding;
import java.time.Instant;

/**
 * A {@link KnowledgeLibrary} as {@link KnowledgeLibraryService#listLibraries} returns it.
 *
 * @param lastIndexedAt last successful completion; failed or running runs never set it
 * @param lastRunStatus outcome of the newest run, {@code null} when never indexed
 * @param succession "Nachfolge offen" (ADR-0036, Entscheidung 6), {@code null} with a capable owner
 */
public record LibrarySummary(
    KnowledgeLibrary library,
    AssetRole myRole,
    long documentCount,
    String ownerName,
    Instant lastIndexedAt,
    JobStatus lastRunStatus,
    SuccessionFinding succession,
    AssetReach reach,
    SourceBlock sourceBlock) {

  /** A summary of a library that is not locked. */
  public LibrarySummary(
      KnowledgeLibrary library,
      AssetRole myRole,
      long documentCount,
      String ownerName,
      Instant lastIndexedAt,
      JobStatus lastRunStatus,
      SuccessionFinding succession,
      AssetReach reach) {
    this(
        library,
        myRole,
        documentCount,
        ownerName,
        lastIndexedAt,
        lastRunStatus,
        succession,
        reach,
        null);
  }
}
