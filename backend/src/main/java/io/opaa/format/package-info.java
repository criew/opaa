/**
 * Turning documents into chunks per format: a {@link io.opaa.format.DocumentFormat} owns reader,
 * splitter, size and metadata; {@code id}/{@code version} are persisted on every chunk ({@link
 * io.opaa.format.ChunkFormatMetadata}). Subpackages {@code file} (by detected content), {@code
 * stream} (named by its source), {@code shared}, {@code chunk}. Depends only on {@code
 * io.opaa.sourceaccess}; owns no run or document state. Chunk size arrives via {@link
 * io.opaa.format.chunk.ChunkSizing}.
 */
package io.opaa.format;
