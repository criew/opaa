package io.opaa.retrieval;

import io.opaa.api.types.RetrievalStageName;

/**
 * One named step of the retrieval pipeline. Structurally a stage cannot change the permission context
 * ({@link RetrievalContext} is read-only), cannot see candidates beyond the state (only search stages
 * extend the pool via {@link RetrievalState#withSearchResults}) and cannot stay silent ({@link
 * StageOutcome} requires a {@link StageExplanation}).
 */
public interface RetrievalStage {

  /** Which stage this is; unique across the registered stages of one pipeline. */
  RetrievalStageName name();

  /**
   * Runs the stage. Must not mutate {@code state} or anything reachable from {@code context} -
   * returns a new state instead.
   */
  StageOutcome apply(RetrievalContext context, RetrievalState state);

  /**
   * Whether this stage may be switched off. {@code true} for every stage except the one that
   * establishes the permission filter: "without that stage" would not be a measurable pipeline
   * variant but a search without a rights filter.
   */
  default boolean switchable() {
    return true;
  }
}
