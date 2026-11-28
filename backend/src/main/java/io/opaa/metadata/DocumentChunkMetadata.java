package io.opaa.metadata;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The metadata a document lends to its chunks (ADR-0024, Entscheidung 5). A key of {@link
 * #managedKeys()} absent from {@link #values()} is removed from the chunks, so the managed set
 * lists the library's fields even without values; keys outside it are never touched.
 *
 * @param contextTitle the Kernfeld Titel for the prefix; {@code null} lets the caller's fallback
 *     apply
 */
public record DocumentChunkMetadata(
    Map<String, Object> values,
    Set<String> managedKeys,
    String contextTitle,
    List<String> contextPrefixValues) {

  public static final DocumentChunkMetadata EMPTY =
      new DocumentChunkMetadata(Map.of(), CoreMetadataChunkKeys.ALL, null, List.of());

  public DocumentChunkMetadata {
    values = Map.copyOf(values);
    managedKeys = Set.copyOf(managedKeys);
    contextPrefixValues = List.copyOf(contextPrefixValues);
  }

  /**
   * The fingerprint of this document's prefix under {@code effectiveTitle} - what a chunk write
   * records and what the Nachlauf compares against. Takes the effective title rather than {@link
   * #contextTitle()} because the ingest's own fallback (a humanised file name) is part of the
   * prefix and therefore part of its identity.
   */
  public String contextPrefixStamp(String effectiveTitle) {
    return ChunkContextPrefix.stampOf(effectiveTitle, contextPrefixValues);
  }
}
