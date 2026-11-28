package io.opaa.indexing.maintenance;

import io.opaa.indexing.chunk.EmbeddingIdentity;
import io.opaa.indexing.chunk.EmbeddingIndexRecord;

/**
 * The vector index and its re-embedding as the administration sees them, without content. Chunks
 * of private libraries count only where their owners reach the minimum group size ({@code
 * PersonThreshold}, ADR-0049).
 *
 * @param running whether a run is working right now, here or on a live instance
 * @param previous the model a discard goes back to; {@code null} while no change waits
 * @param switching whether a live run builds the target column's index; a discard waits
 */
public record EmbeddingReindexProgress(
    EmbeddingIdentity current,
    EmbeddingIdentity configured,
    boolean stale,
    boolean running,
    EmbeddingIndexRecord.Run lastRun,
    long totalChunks,
    long embeddedChunks,
    boolean privateLibrariesCounted,
    EmbeddingIdentity previous,
    boolean switching,
    long withoutCurrentVector) {}
