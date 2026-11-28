package io.opaa.indexing.maintenance;

/**
 * What one {@link PipelineReindexService#reindexBatch} call did; {@link #isEmpty()} means drained.
 *
 * @param markedForNextRun remote documents marked for their connector run; stale until it runs
 * @param skippedDocuments not advanced: file not readable here, pipeline failure (both unchanged),
 *     or chunks still naming the fallback pipeline after re-index (loop protection; re-parsed on
 *     every call for that pipeline)
 * @param removedOrphanChunkSets chunk sets without a document row, deleted
 */
public record PipelineReindexResult(
    int reindexedDocuments,
    int markedForNextRun,
    int skippedDocuments,
    int removedOrphanChunkSets) {

  static final PipelineReindexResult NOTHING_TO_DO = new PipelineReindexResult(0, 0, 0, 0);

  /**
   * Whether this call advanced nothing; ignores {@link #skippedDocuments()}, else a caller would
   * retry the same unreachable documents forever.
   */
  public boolean isEmpty() {
    return reindexedDocuments == 0 && markedForNextRun == 0 && removedOrphanChunkSets == 0;
  }
}
