package io.opaa.format;

import io.opaa.sourceaccess.LoggedName;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Routes an admitted document to its {@link DocumentFormat} by detected content, via {@link
 * SupportedDocumentFormats#decideForFileName}; admission derives from the same formats ({@link
 * #supportedFormats()}), and an admitted document always gets a pipeline, the fallback at least.
 * Two pipelines claiming one format, or two formats admitting one extension or media type, fail at
 * startup.
 */
public class DocumentFormatRegistry {

  private static final Logger log = LoggerFactory.getLogger(DocumentFormatRegistry.class);

  private final Map<String, DocumentFormat> byFormat;
  private final DocumentFormat fallback;
  private final List<DocumentFormat> all;
  private final Set<String> allPassthroughMetadataKeys;
  private final SupportedDocumentFormats supportedFormats;

  /**
   * @param pipelines every registered pipeline, including {@code fallback} itself when it is a bean
   *     of the same type - it is filtered out of the format claims here rather than at every call
   *     site, so a future pipeline is registered by declaring a bean and nothing else
   */
  public DocumentFormatRegistry(List<DocumentFormat> pipelines, DocumentFormat fallback) {
    this.fallback = fallback;
    // The fallback is reported among the registered pipelines even if a caller passed a list that
    // does not contain it - it is a pipeline chunks are attributed to, so a status view that omits
    // it would report those chunks as belonging to a pipeline this deployment does not have.
    this.all =
        pipelines.contains(fallback)
            ? pipelines.stream().distinct().toList()
            : java.util.stream.Stream.concat(
                    pipelines.stream(), java.util.stream.Stream.of(fallback))
                .distinct()
                .toList();
    Map<String, DocumentFormat> claims = new HashMap<>();
    for (DocumentFormat pipeline : all) {
      if (pipeline == fallback) {
        continue;
      }
      for (String format : pipeline.handledFormats()) {
        DocumentFormat previous = claims.put(format, pipeline);
        if (previous != null) {
          throw new IllegalStateException(
              "Two document pipelines claim format "
                  + format
                  + ": "
                  + previous.id()
                  + " and "
                  + pipeline.id());
        }
      }
    }
    this.byFormat = Map.copyOf(claims);
    Set<String> passthroughKeys = new HashSet<>();
    for (DocumentFormat pipeline : all) {
      Set<String> declared = pipeline.passthroughMetadataKeys();
      if (declared == null) {
        throw new IllegalStateException(
            "Document pipeline " + pipeline.id() + " returned null from passthroughMetadataKeys()");
      }
      passthroughKeys.addAll(declared);
    }
    this.allPassthroughMetadataKeys = Set.copyOf(passthroughKeys);
    this.supportedFormats = new SupportedDocumentFormats(all);
  }

  /**
   * What the registered formats admit, derived from the same list this registry routes on - so
   * admission and routing can never disagree about which formats exist. The application's single
   * {@link SupportedDocumentFormats} bean is this one.
   */
  public SupportedDocumentFormats supportedFormats() {
    return supportedFormats;
  }

  /**
   * The pipeline and the extension it was routed on, for {@link DocumentFormatSource#ofFile(Path,
   * String, String)}.
   *
   * @param detectedExtension {@code null} exactly when routing fell back to the fallback pipeline
   * @param formatDetectionFailed {@code true} only when the bytes could not be read; transient, not
   *     "no extension"
   */
  public record Routed(
      DocumentFormat pipeline,
      String detectedExtension,
      boolean formatDetectionFailed,
      String detectedMediaType) {

    public Routed(DocumentFormat pipeline, String detectedExtension) {
      this(pipeline, detectedExtension, false, null);
    }
  }

  /**
   * The pipeline for {@code file}, decided from its bytes. A file whose content cannot be read for
   * detection (deleted or permission-denied since it was discovered) falls back rather than failing
   * here - the subsequent read attempt inside the pipeline reports the real problem.
   */
  public DocumentFormat pipelineFor(Path file, String fileName) {
    return routedPipelineFor(file, fileName).pipeline();
  }

  /**
   * Like {@link #pipelineFor(Path, String)}, but also returns the extension the routing decision
   * resolved to - see {@link Routed}'s own Javadoc for why a pipeline needs it at all.
   */
  public Routed routedPipelineFor(Path file, String fileName) {
    return routedPipelineFor(file, fileName, LoggedName.OPEN);
  }

  /**
   * {@link #routedPipelineFor(Path, String)}, its log line naming the file as {@code names} does.
   */
  public Routed routedPipelineFor(Path file, String fileName, LoggedName names) {
    try {
      return routedPipelineFor(fileName, SupportedDocumentFormats.detectMediaType(file));
    } catch (IOException e) {
      log.warn(
          "Could not read {} to route it to a pipeline, using the fallback pipeline",
          names.of(file),
          names.of(e));
      return new Routed(fallback, null, true, null);
    }
  }

  /**
   * The pipeline for a document with this name whose content Tika detected as {@code mediaType}.
   */
  public DocumentFormat pipelineFor(String fileName, String detectedMediaType) {
    return routedPipelineFor(fileName, detectedMediaType).pipeline();
  }

  private Routed routedPipelineFor(String fileName, String detectedMediaType) {
    SupportedDocumentFormats.ContentDecision decision =
        supportedFormats.decideForFileName(fileName, detectedMediaType);
    if (!decision.supported()) {
      return new Routed(fallback, null, false, detectedMediaType);
    }
    DocumentFormat pipeline = byFormat.getOrDefault(decision.detectedExtension(), fallback);
    return new Routed(pipeline, decision.detectedExtension(), false, detectedMediaType);
  }

  /**
   * The pipeline for content no specialized pipeline claims - a file of an admitted but unclaimed
   * format, or text that never was a file and names no pipeline of its own (see {@code
   * DocumentIngestService#ingest}).
   */
  public DocumentFormat fallbackPipeline() {
    return fallback;
  }

  /**
   * The registered pipeline with {@code id}, for a caller that invokes a pipeline directly instead
   * of routing by format - a Confluence page body or a feed entry's main content, neither of which
   * is a file.
   */
  public java.util.Optional<DocumentFormat> pipelineById(String id) {
    return all.stream().filter(pipeline -> pipeline.id().equals(id)).findFirst();
  }

  /**
   * The id of the pipeline that claims a chunk's stored {@code routingExtension} today, without
   * re-reading the source; {@code null} or {@link ChunkFormatMetadata#NO_ROUTING_EXTENSION}
   * resolves to {@link #fallbackPipeline()}.
   */
  public String pipelineIdForRoutingExtension(String routingExtension) {
    if (routingExtension == null || routingExtension.isEmpty()) {
      return fallback.id();
    }
    return byFormat.getOrDefault(routingExtension, fallback).id();
  }

  /** Every registered pipeline - the source of the reported current versions. */
  public Collection<DocumentFormat> pipelines() {
    return all;
  }

  /**
   * The union of every registered pipeline's {@link DocumentFormat#passthroughMetadataKeys()},
   * computed once rather than read per chunk. {@code DocumentIngestService#storeChunks} filters
   * against this union, not against the single pipeline it was called with: chunks from a nested
   * pipeline are stored under the outer pipeline's id, so a key only the inner one declares must
   * still pass through.
   */
  public Set<String> allPassthroughMetadataKeys() {
    return allPassthroughMetadataKeys;
  }
}
