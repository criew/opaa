package io.opaa.search;

import java.util.List;
import java.util.UUID;

/**
 * Every stored chunk of one document in {@code chunk_index} order. {@code chunkCount} is the count
 * recorded at indexing, so a gap to the list stays visible.
 */
public record DocumentChunks(
    UUID documentId,
    String documentTitle,
    UUID libraryId,
    String libraryName,
    int chunkCount,
    List<ChunkInspection> chunks) {}
