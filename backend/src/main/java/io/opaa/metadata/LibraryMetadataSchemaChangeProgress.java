package io.opaa.metadata;

import java.util.UUID;

/**
 * The schema-change state of one library for the index status page (ADR-0024); the search stays
 * available during the Mischzustand.
 *
 * @param lastSkippedDocuments what the latest Charge could not advance, on any instance; 0 before
 */
public record LibraryMetadataSchemaChangeProgress(
    UUID libraryId, long pendingChanges, long pendingDocuments, long lastSkippedDocuments) {

  public static LibraryMetadataSchemaChangeProgress empty(UUID libraryId) {
    return new LibraryMetadataSchemaChangeProgress(libraryId, 0, 0, 0);
  }
}
