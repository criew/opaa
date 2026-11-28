package io.opaa.test;

import io.opaa.api.types.DocumentStatus;
import io.opaa.format.chunk.ChunkMetadataKeys;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.SourceType;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.VectorStore;

/** An indexed Markdown upload with its passages written straight into the vector store. */
public final class PassageDocuments {

  /** One chunk: its index, its text and its location, {@code null} for none. */
  public record Passage(int index, String text, String location) {}

  private PassageDocuments() {}

  public static Passage passage(int index, String text, String location) {
    return new Passage(index, text, location);
  }

  /** Stores the document row and its chunks; returns the document's id. */
  public static UUID insert(
      DocumentRepository documents,
      VectorStore vectorStore,
      UUID organizationId,
      UUID library,
      String fileName,
      List<Passage> passages) {
    io.opaa.knowledge.Document document =
        new io.opaa.knowledge.Document(
            fileName, "/" + fileName, "text/markdown", 100L, SourceType.UPLOAD);
    document.setLibraryId(library);
    document.setOrganizationId(organizationId);
    document.setStatus(DocumentStatus.INDEXED);
    document.setChunkCount(passages.size());
    document.setIndexedAt(Instant.now());
    documents.save(document);

    List<Document> chunks = new ArrayList<>();
    for (Passage passage : passages) {
      Map<String, Object> metadata = new LinkedHashMap<>();
      metadata.put("document_id", document.getId().toString());
      metadata.put("library_id", library.toString());
      metadata.put("file_name", fileName);
      metadata.put("chunk_index", passage.index());
      if (passage.location() != null) {
        metadata.put(ChunkMetadataKeys.LOCATION_METADATA_KEY, passage.location());
      }
      chunks.add(new Document(passage.text(), metadata));
    }
    vectorStore.add(chunks);
    return document.getId();
  }
}
