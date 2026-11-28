package io.opaa.format.shared;

import io.opaa.format.chunk.ChunkMetadataKeys;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.ai.document.Document;

/**
 * Builds the single, deduplicated leading chunk a page header/footer or slide-master text
 * contributes to a document - shared by the ODT, ODP and DOCX pipelines. Header/footer or
 * master-slide text repeats on every page/slide; a caller collects it once, up front, rather than
 * duplicating it into every chunk or dropping it entirely.
 */
public final class RepeatingHeaderChunk {

  private RepeatingHeaderChunk() {}

  /**
   * @param location the {@code location} value of this leading chunk (e.g. "Kopf-/Fußzeile")
   * @return the leading chunk (several only beyond {@link
   *     HeadingSectionSplitter#HARD_CHUNK_CHAR_LIMIT}), or none when {@code text} is blank or
   *     contains no letter
   */
  public static List<Document> of(HeadingSectionSplitter splitter, String location, String text) {
    if (text == null || text.isBlank()) {
      return List.of();
    }
    String stripped = text.strip();
    if (stripped.codePoints().noneMatch(Character::isLetter)) {
      return List.of();
    }
    Map<String, Object> metadata = new HashMap<>();
    metadata.put(ChunkMetadataKeys.LOCATION_METADATA_KEY, location);
    return splitter.boundedChunks(null, stripped, metadata);
  }
}
