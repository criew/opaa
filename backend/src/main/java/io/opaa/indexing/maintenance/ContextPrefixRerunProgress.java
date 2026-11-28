package io.opaa.indexing.maintenance;

import java.util.UUID;

/**
 * Kontextpräfix state of one library over its {@code INDEXED} documents (ADR-0026); a mixed state
 * of old and new prefixes is a permitted operating state, search covers both.
 *
 * @param pendingDocuments documents with a cleared prefix stamp, plus those that never had one
 * @param lastSkippedDocuments skipped by the most recent Nachlauf call on any instance; 0 before
 */
public record ContextPrefixRerunProgress(
    UUID libraryId,
    long totalDocuments,
    long currentDocuments,
    long pendingDocuments,
    long lastSkippedDocuments) {

  public static ContextPrefixRerunProgress empty(UUID libraryId) {
    return new ContextPrefixRerunProgress(libraryId, 0, 0, 0, 0);
  }

  public boolean isComplete() {
    return pendingDocuments == 0;
  }
}
