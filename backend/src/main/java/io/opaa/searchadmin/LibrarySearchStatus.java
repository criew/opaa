package io.opaa.searchadmin;

import io.opaa.indexing.maintenance.ContextPrefixRerunProgress;
import io.opaa.indexing.maintenance.MetadataBackfillProgress;
import io.opaa.metadata.LibraryMetadataSchemaChangeProgress;
import io.opaa.metadata.ModelExtractionStats;
import java.time.Instant;
import java.util.UUID;

/**
 * One library's index state; full-text counts come only from {@code
 * io.opaa.indexing.maintenance.FullTextIndexFillStateService}.
 *
 * @param vectorChunkCount chunks in the vector store; a gap to {@code chunkCount} is a finding
 * @param lowChunkDocumentCount documents indexed with no or auffällig wenige chunks
 */
public record LibrarySearchStatus(
    UUID libraryId,
    String libraryName,
    long documentCount,
    long indexedDocumentCount,
    long pendingDocumentCount,
    long failedDocumentCount,
    long lowChunkDocumentCount,
    long chunkCount,
    long vectorChunkCount,
    Instant lastIndexedAt,
    long fullTextIndexedChunks,
    long fullTextOutdatedChunks,
    MetadataBackfillProgress metadataBackfill,
    ModelExtractionStats modelExtraction,
    ContextPrefixRerunProgress contextPrefixRerun,
    LibraryMetadataSchemaChangeProgress metadataSchemaChanges) {

  /** Whether an index holds what it is supposed to hold. */
  public enum IndexCondition {
    EMPTY,
    READY,
    INCOMPLETE,
    OUTDATED
  }

  /** Empty without chunks, incomplete while documents are still waiting, otherwise ready. */
  public IndexCondition vectorIndexCondition() {
    if (vectorChunkCount == 0) {
      return IndexCondition.EMPTY;
    }
    return pendingDocumentCount > 0 ? IndexCondition.INCOMPLETE : IndexCondition.READY;
  }

  /**
   * Outdated while a row still carries an older tsv version - found by the lexical path all the
   * same, only without the lexemes the current version adds, and brought up to date by the pipeline
   * re-index alone (ADR-0028). A library must never look flawlessly READY while that backlog is
   * open.
   */
  public IndexCondition fullTextIndexCondition() {
    if (vectorChunkCount == 0) {
      return IndexCondition.EMPTY;
    }
    return fullTextOutdatedChunks > 0 ? IndexCondition.OUTDATED : IndexCondition.READY;
  }
}
