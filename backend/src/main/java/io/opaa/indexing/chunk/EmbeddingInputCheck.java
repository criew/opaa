package io.opaa.indexing.chunk;

import java.util.List;
import java.util.Map;

/**
 * What {@link VectorChunkStore#checkInputs} found for chunks whose input could reach the limit.
 *
 * @param vectors vectors of inputs embedded whole, keyed by input text, for reuse
 * @param unverified positions of chunks embedded without a token count from the endpoint
 * @param generation the model generation of {@code vectors}; reuse only under the same one
 */
public record EmbeddingInputCheck(
    Map<String, float[]> vectors,
    List<Overlong> overlong,
    List<Integer> unverified,
    Map<String, float[]> cutVectors,
    long generation) {

  /**
   * One chunk the endpoint proved too long.
   *
   * @param position the chunk's position in the checked list
   * @param reportedTokens the token count the endpoint reported for it, or {@code null} when it
   *     refused the input instead
   */
  public record Overlong(int position, Integer reportedTokens) {}
}
