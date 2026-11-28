package io.opaa.metadata;

/**
 * The Folgekosten of one planned schema change (ADR-0026) as concrete numbers.
 *
 * @param affectedChunks 0 unless the change is prefix-effective
 * @param embeddingCalls one per chunk, so equal to {@code affectedChunks} or 0
 */
public record MetadataChangeImpact(
    long affectedDocuments,
    long affectedChunks,
    long embeddingCalls,
    long estimatedSeconds,
    boolean reembeddingRequired,
    EmbeddingRateEstimator.RateSource rateSource) {

  public static MetadataChangeImpact free(EmbeddingRateEstimator.RateSource rateSource) {
    return new MetadataChangeImpact(0, 0, 0, 0, false, rateSource);
  }
}
