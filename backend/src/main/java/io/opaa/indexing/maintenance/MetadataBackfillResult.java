package io.opaa.indexing.maintenance;

/**
 * What one {@link MetadataBackfillService#backfillBatch} call did. {@link #isEmpty()} signals to
 * stop calling and ignores {@link #skippedDocuments()}, else a call that only skips would repeat
 * forever.
 *
 * @param markedForNextRun remote documents marked for their next connector run; still pending
 */
public record MetadataBackfillResult(
    int processedDocuments, int markedForNextRun, int skippedDocuments) {

  public static final MetadataBackfillResult NOTHING_TO_DO = new MetadataBackfillResult(0, 0, 0);

  public boolean isEmpty() {
    return processedDocuments == 0 && markedForNextRun == 0;
  }
}
