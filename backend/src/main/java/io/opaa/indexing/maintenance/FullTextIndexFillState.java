package io.opaa.indexing.maintenance;

import io.opaa.indexing.chunk.FullTextChunkStore;
import java.util.UUID;

/**
 * Full-text fill state of one library (ADR-0065): {@code outdatedChunks} counts rows not at {@link
 * FullTextChunkStore#CURRENT_TSV_VERSION} ("not at", matching the re-index, so {@code indexedChunks}
 * and {@code outdatedChunks} partition the rows). All counts come from one query over rows whose
 * chunk still exists.
 */
public record FullTextIndexFillState(
    UUID libraryId, long totalChunks, long indexedChunks, long outdatedChunks) {

  /**
   * {@code true} once every row is at {@link FullTextChunkStore#CURRENT_TSV_VERSION} and every chunk
   * has a row; a shortfall against {@link #totalChunks} is a finding, not a backlog.
   */
  public boolean isUpToDate() {
    return outdatedChunks == 0 && indexedChunks == totalChunks;
  }
}
