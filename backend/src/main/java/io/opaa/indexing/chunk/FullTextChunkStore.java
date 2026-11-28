package io.opaa.indexing.chunk;

import java.util.List;
import java.util.UUID;
import org.springframework.ai.document.DefaultContentFormatter;
import org.springframework.ai.document.MetadataMode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Writes and deletes {@code chunk_full_text} rows (ADR-0065). Called only by {@link
 * VectorChunkStore}, which owns both writes and deletes, so no chunk is vectorised without a
 * full-text row and no full-text row outlives its vector chunk.
 */
@Component
public class FullTextChunkStore {

  /**
   * The PostgreSQL text-search configuration every {@code content_tsv} value is built with
   * (ADR-0065, Entscheidung 2). Public so the lexical search path builds a matching {@code
   * to_tsquery} call instead of hardcoding {@code "german"} independently, which would be exactly
   * the kind of drift that silently breaks matching. No compound splitting is layered on top: the
   * specification makes that an outcome of the benchmark, not a precaution.
   */
  public static final String TEXT_SEARCH_CONFIGURATION = "german";

  /**
   * The {@code content_tsv} weight the undecomposed identifier lexemes carry. {@code A} is the
   * highest of PostgreSQL's four weights and body text carries the default {@code D}, so a chunk
   * matching the exact identifier outranks one matching only the bare number the German analysis
   * chain left behind - which keeps "§ 34" and "§ 35" apart in the ranking, not only in the match.
   */
  static final String IDENTIFIER_LEXEME_WEIGHT = "A";

  /**
   * {@code content_tsv_version} of every written row. <b>Raise it whenever the stored lexemes
   * change</b>; older rows are refreshed only by {@link
   * io.opaa.indexing.maintenance.PipelineReindexService#reindexBatch}. Search does not filter on it
   * (ADR-0028), which is only sound while every raise is additive; a breaking change must
   * reintroduce a version filter in {@code FullTextChunkSearch}.
   */
  public static final short CURRENT_TSV_VERSION = 7;

  private final JdbcTemplate jdbcTemplate;

  public FullTextChunkStore(JdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  /**
   * Upserts one row per chunk under its {@code vector_store.id}: German analysis plus {@link
   * FullTextIdentifiers} lexemes at {@link #IDENTIFIER_LEXEME_WEIGHT}, built with {@code
   * to_tsvector} so {@code setweight} applies. Indexes the chunk's {@code EMBED} form, prefix
   * included (ADR-0024); a chunk with Spring AI's default formatter is indexed by its raw text.
   */
  void indexChunks(List<org.springframework.ai.document.Document> chunks) {
    if (chunks.isEmpty()) {
      return;
    }
    jdbcTemplate.batchUpdate(
        "INSERT INTO chunk_full_text (chunk_id, document_id, library_id, content_tsv, "
            + "content_tsv_version) VALUES (?, ?, ?, "
            + "to_tsvector(?::regconfig, ?) || setweight(to_tsvector('simple', ?), '"
            + IDENTIFIER_LEXEME_WEIGHT
            + "'), ?) "
            + "ON CONFLICT (chunk_id) DO UPDATE SET "
            + "content_tsv = EXCLUDED.content_tsv, "
            + "content_tsv_version = EXCLUDED.content_tsv_version",
        chunks,
        chunks.size(),
        (ps, chunk) -> {
          ps.setObject(1, UUID.fromString(chunk.getId()));
          ps.setObject(
              2,
              UUID.fromString(
                  (String) chunk.getMetadata().get(VectorChunkStore.DOCUMENT_ID_METADATA_KEY)));
          ps.setObject(
              3,
              UUID.fromString(
                  (String) chunk.getMetadata().get(VectorChunkStore.LIBRARY_ID_METADATA_KEY)));
          String indexedText = indexedTextOf(chunk);
          ps.setString(4, TEXT_SEARCH_CONFIGURATION);
          ps.setString(5, indexedText);
          ps.setString(6, String.join(" ", FullTextIdentifiers.extract(indexedText)));
          ps.setShort(7, CURRENT_TSV_VERSION);
        });
  }

  /**
   * See {@link #indexChunks}: the chunk's own formatter, never Spring AI's metadata-spelling one.
   */
  private static String indexedTextOf(org.springframework.ai.document.Document chunk) {
    return chunk.getContentFormatter() instanceof DefaultContentFormatter
        ? chunk.getText()
        : chunk.getFormattedContent(MetadataMode.EMBED);
  }

  /**
   * Deletes every {@code chunk_full_text} row for {@code documentId} - mirrors {@link
   * VectorChunkStore#deleteByDocumentId}, which is what keeps that class's stated invariant true: a
   * full-text row can never outlive the vector chunk it belongs to.
   */
  void deleteByDocumentId(UUID documentId) {
    jdbcTemplate.update("DELETE FROM chunk_full_text WHERE document_id = ?", documentId);
  }

  /**
   * Deletes every {@code chunk_full_text} row for {@code libraryId} - mirrors {@link
   * VectorChunkStore#deleteByLibraryId}.
   */
  void deleteByLibraryId(UUID libraryId) {
    jdbcTemplate.update("DELETE FROM chunk_full_text WHERE library_id = ?", libraryId);
  }
}
