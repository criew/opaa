package io.opaa.indexing.maintenance;

import io.opaa.format.ChunkFormatMetadata;
import java.util.UUID;

/**
 * Pipeline-version fill state of one library.
 *
 * @param currentVersionChunks chunks at the current version and chunking configuration of the
 *     pipeline that handles their format today
 * @param staleChunks chunks below that, routed elsewhere today, or cut under another configuration;
 *     counted directly, since chunks of unregistered pipelines are neither current nor stale
 */
public record PipelineVersionProgress(
    UUID libraryId, long totalChunks, long currentVersionChunks, long staleChunks) {

  /** Whether nothing in this library is waiting for a pipeline-version re-index. */
  public boolean isComplete() {
    return staleChunks == 0;
  }
}
