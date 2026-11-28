package io.opaa.retrieval;

import io.opaa.api.types.RetrievalStageName;
import java.util.Set;

/**
 * What {@link RetrievalStageName#RELEVANCE_CUTOFF} decided: {@link
 * RetrievalStageName#DOCUMENT_COMPLETION} fills to {@code budget} (the selection size after the
 * cut) instead of {@code top-k} and never draws a chunk from {@code removedChunkIds} back in.
 */
public record RelevanceCut(int budget, Set<String> removedChunkIds) {

  public RelevanceCut {
    removedChunkIds = Set.copyOf(removedChunkIds);
  }
}
