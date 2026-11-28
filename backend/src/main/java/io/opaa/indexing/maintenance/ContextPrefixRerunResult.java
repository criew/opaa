package io.opaa.indexing.maintenance;

/**
 * What one {@link ContextPrefixRerunService#rerunBatch} call did. {@link #isEmpty()} signals to
 * stop calling and ignores {@link #skippedDocuments()}, else a call that only skips would repeat
 * forever.
 *
 * @param skippedDocuments documents not advanced; unchanged, they keep their chunks and stay
 *     pending
 */
public record ContextPrefixRerunResult(int processedDocuments, int skippedDocuments) {

  static final ContextPrefixRerunResult NOTHING_TO_DO = new ContextPrefixRerunResult(0, 0);

  public boolean isEmpty() {
    return processedDocuments == 0;
  }
}
