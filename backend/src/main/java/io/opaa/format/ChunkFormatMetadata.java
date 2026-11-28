package io.opaa.format;

/**
 * The chunk metadata keys carrying the id and version of the pipeline that produced a chunk,
 * written by {@code DocumentIngestService#storeChunks} and read by {@code
 * io.opaa.indexing.maintenance.PipelineReindexService} to select "every chunk below version N".
 */
public final class ChunkFormatMetadata {

  public static final String PIPELINE_ID_METADATA_KEY = "pipeline_id";
  public static final String PIPELINE_VERSION_METADATA_KEY = "pipeline_version";

  /**
   * The pipeline id attributed to chunks written before this metadata existed, all produced by the
   * reader that {@code TikaFallbackFormat} still is; persisted, hence declared here and referenced
   * there. Its {@link #LEGACY_PIPELINE_VERSION} is below every real version, so a re-index selects
   * it.
   */
  public static final String LEGACY_PIPELINE_ID = "tika-fallback";

  /** See {@link #LEGACY_PIPELINE_ID}. Below every {@link DocumentFormat#version()}, which is 1+. */
  public static final int LEGACY_PIPELINE_VERSION = 0;

  /**
   * The extension {@link DocumentFormatRegistry#routedPipelineFor} actually resolved when this
   * chunk was written, never the chunk's file name. Absent where routing could not be attempted or
   * completed, in which case {@code io.opaa.indexing.maintenance.PipelineReindexService} falls back
   * to its file-name approximation instead of an exact comparison.
   */
  public static final String ROUTING_EXTENSION_METADATA_KEY = "routing_extension";

  /**
   * The sentinel {@link #ROUTING_EXTENSION_METADATA_KEY} carries when routing resolved no extension
   * at all (content admits nothing) - distinct from the key's absence. Required, not merely chosen:
   * {@code org.springframework.ai.document.Document}'s constructor asserts no metadata value is
   * {@code null} (spring-ai-commons, {@code Assert.noNullElements}), so {@code null} itself could
   * never be written.
   */
  public static final String NO_ROUTING_EXTENSION = "";

  /**
   * The {@link DocumentFormat#chunkingFingerprint()} of the format that cut this chunk, written
   * only by formats whose cut a setting influences. A chunk whose value no longer matches its
   * format's current one is due for the re-index although its version is current.
   */
  public static final String CHUNKING_FINGERPRINT_METADATA_KEY = "chunking_fingerprint";

  private ChunkFormatMetadata() {}
}
