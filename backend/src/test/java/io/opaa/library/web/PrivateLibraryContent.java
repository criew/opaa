package io.opaa.library.web;

import io.opaa.format.ChunkFormatMetadata;
import io.opaa.indexing.chunk.VectorChunkStore;
import io.opaa.organization.Organization;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Rows a private library holds after real runs of the person probe, each naming the library's
 * content: the document, its chunk, a metadata value, a folder and a run's error event.
 */
final class PrivateLibraryContent {

  private PrivateLibraryContent() {}

  /** An indexed PDF of the person probe at {@code path}. */
  static void document(
      JdbcTemplate jdbc, UUID document, String fileName, String path, UUID library) {
    jdbc.update(
        "INSERT INTO documents (id, file_name, file_path, content_type, file_size, chunk_count,"
            + " indexed_at, checksum, status, source_type, library_id, organization_id, created_at)"
            + " VALUES (?, ?, ?, 'application/pdf', 1024, 1, now(), ?, 'INDEXED', 'PERSON_PROBE',"
            + " ?, ?, now())",
        document,
        fileName,
        path,
        "checksum-" + document,
        library,
        Organization.DEFAULT_ID);
  }

  /** The document's one chunk, in the vector and the full-text store; returns its id. */
  static UUID chunk(
      JdbcTemplate jdbc,
      VectorChunkStore chunks,
      UUID document,
      UUID library,
      String fileName,
      String content) {
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put(VectorChunkStore.DOCUMENT_ID_METADATA_KEY, document.toString());
    metadata.put(VectorChunkStore.LIBRARY_ID_METADATA_KEY, library.toString());
    metadata.put("organization_id", Organization.DEFAULT_ID.toString());
    metadata.put("file_name", fileName);
    metadata.put("chunk_index", 0);
    metadata.put(
        ChunkFormatMetadata.PIPELINE_ID_METADATA_KEY, ChunkFormatMetadata.LEGACY_PIPELINE_ID);
    metadata.put(ChunkFormatMetadata.PIPELINE_VERSION_METADATA_KEY, 0);
    metadata.put(
        ChunkFormatMetadata.ROUTING_EXTENSION_METADATA_KEY,
        ChunkFormatMetadata.NO_ROUTING_EXTENSION);
    chunks.addChunks(List.of(new org.springframework.ai.document.Document(content, metadata)));
    return jdbc.queryForObject(
        "SELECT id FROM vector_store WHERE metadata->>'document_id' = ?",
        UUID.class,
        document.toString());
  }

  /**
   * The library's metadata field {@code field} labelled {@code label}, with the document's value.
   */
  static void metadataValue(
      JdbcTemplate jdbc, UUID library, UUID document, UUID field, String label, String value) {
    jdbc.update(
        "INSERT INTO library_metadata_fields (id, library_id, field_key, label, field_type,"
            + " value_pattern, filter_enabled, sort_order, created_at, updated_at)"
            + " VALUES (?, ?, 'aktenzeichen', ?, 'PATTERN', '.*', true, 10, now(), now())",
        field,
        library,
        label);
    jdbc.update(
        "INSERT INTO document_metadata_values (id, document_id, field_key, text_value, origin,"
            + " library_field_id, created_at, updated_at)"
            + " VALUES (?, ?, 'lib:aktenzeichen', ?, 'MANUAL', ?, now(), now())",
        UUID.randomUUID(),
        document,
        value,
        field);
  }

  static void folder(JdbcTemplate jdbc, UUID folder, UUID library, String name) {
    jdbc.update(
        "INSERT INTO library_folders (id, library_id, name, organization_id) VALUES (?, ?, ?, ?)",
        folder,
        library,
        name,
        Organization.DEFAULT_ID);
  }

  /** An error event of run {@code job} naming the file and its path. */
  static void errorEvent(JdbcTemplate jdbc, UUID job, String fileName, String path) {
    jdbc.update(
        "INSERT INTO indexing_run_events (id, job_id, category, message, reference)"
            + " VALUES (?, ?, 'ERROR', ?, ?)",
        UUID.randomUUID(),
        job,
        "Nicht lesbar: " + fileName,
        path);
  }
}
