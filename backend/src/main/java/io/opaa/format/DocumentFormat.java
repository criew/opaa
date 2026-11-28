package io.opaa.format;

import io.opaa.format.chunk.ChunkMetadataKeys;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * One ingestion pipeline: reader, splitter, metadata enrichment and chunk size for one class of
 * documents. A new format is one implementation plus bean; admission is declared via {@link
 * #admittedFormats()}. Every chunk carries {@link #id()} and {@link #version()}; raise the version
 * whenever the cut or the emitted structure metadata changes, so a selective re-index works.
 */
public interface DocumentFormat {

  /**
   * Stable identity, persisted on every chunk this pipeline produces - renaming it orphans the
   * existing corpus from its pipeline, so it is part of the persisted contract, not a display name.
   */
  String id();

  /**
   * The version of the cut and structure metadata this pipeline currently produces. Raised on a
   * change to either; never on a behaviour-neutral fix.
   */
  short version();

  /**
   * One {@link FormatAdmission} per admitted extension; empty for a format named by its source
   * ({@code io.opaa.format.stream}). Two formats declaring the same extension or media type fail at
   * context startup ({@link SupportedDocumentFormats}).
   */
  default Set<FormatAdmission> admittedFormats() {
    return Set.of();
  }

  /**
   * The configured values this format's cut depends on, as a stable string on every chunk ({@link
   * ChunkFormatMetadata#CHUNKING_FINGERPRINT_METADATA_KEY}), so a changed setting selects the
   * chunks for re-index without a version raise; {@code null} if no setting matters. Adding a
   * setting must map existing values onto the new form, or the whole corpus becomes stale once.
   */
  default String chunkingFingerprint() {
    return null;
  }

  /**
   * What a chunk of this format without a recorded fingerprint counts as - the setting it was cut
   * under before fingerprints were written. Defaults to {@link #chunkingFingerprint()}, so an
   * unrecorded chunk is never due unless the format knows that earlier setting.
   */
  default String unrecordedChunkingFingerprint() {
    return chunkingFingerprint();
  }

  /**
   * Whether a chunk of this format recording {@code recordedFingerprint} ({@code null}: nothing
   * recorded) was cut under another configuration than this format's current one.
   */
  default boolean cutUnderOtherConfiguration(String recordedFingerprint) {
    String current = chunkingFingerprint();
    if (current == null) {
      return false;
    }
    String recorded =
        recordedFingerprint != null ? recordedFingerprint : unrecordedChunkingFingerprint();
    return recorded != null && !current.equals(recorded);
  }

  /**
   * The extensions this pipeline claims for routing (e.g. {@code ".pdf"}) - the routing key {@link
   * DocumentFormatRegistry} resolves from a document's <em>detected content</em>, never from its
   * file name alone. Derived from {@link #admittedFormats()}, since a format routes what it admits;
   * overridden as empty by the fallback pipeline, which admits extensions without claiming them and
   * handles everything no other pipeline claimed.
   */
  default Set<String> handledFormats() {
    return admittedFormats().stream()
        .map(FormatAdmission::extension)
        .collect(Collectors.toUnmodifiableSet());
  }

  /**
   * Parses and splits {@code source}. A parse failure is reported by throwing; {@link
   * DocumentFormatRunner} maps it to {@link DocumentFormatResult.Outcome#PARSE_FAILED}. Embedded
   * objects not chunked go to {@link DocumentFormatResult#discoveredAttachments()} (ADR-0022),
   * honouring {@link DocumentFormatSource#attachmentIndex()}; {@link DocumentFormatRunner} owns the
   * temp files.
   */
  DocumentFormatResult run(DocumentFormatSource source);

  /**
   * The raw metadata sources of {@code source} alone (ADR-0024) - what {@link #run} would attach as
   * {@link DocumentFormatResult#properties()}, without chunking. Lets the Bestandslauf re-read a
   * document's core fields from its original file without re-chunking or re-embedding it. Never
   * throws for a parse failure; returns {@link DocumentProperties#EMPTY} instead. Defaults to
   * {@code EMPTY} for a pipeline whose format declares nothing usable.
   */
  default DocumentProperties readProperties(DocumentFormatSource source) {
    return DocumentProperties.EMPTY;
  }

  /**
   * Chunk metadata keys this format's own {@link #run} puts on a chunk that {@code storeChunks}
   * carries onto the persisted chunk - a ceiling, never overriding bookkeeping keys or a
   * document-level property such as the source container. Filters against the union of every
   * registered pipeline's declaration ({@link
   * DocumentFormatRegistry#allPassthroughMetadataKeys()}). Never {@code null}.
   */
  default Set<String> passthroughMetadataKeys() {
    return Set.of(ChunkMetadataKeys.LOCATION_METADATA_KEY, ChunkMetadataKeys.ANCHOR_METADATA_KEY);
  }
}
