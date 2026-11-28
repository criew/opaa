/**
 * Where a chunk lands: context prefix, source keys, and the two stores - {@code vector_store} via
 * {@link io.opaa.indexing.chunk.VectorChunkStore} and {@code chunk_full_text} reached only from there.
 * Holds no document, run or job state; {@code document} and {@code maintenance} use this package,
 * not the reverse.
 */
package io.opaa.indexing.chunk;
