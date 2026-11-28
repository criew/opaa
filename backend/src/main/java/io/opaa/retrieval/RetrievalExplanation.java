package io.opaa.retrieval;

import java.util.List;

/**
 * The run's explanation protocol: one {@link StageExplanation} per registered stage in execution
 * order, ran or not, so a candidate cannot vanish from a diagnosis that looks complete. Always
 * produced; keeping it is the caller's decision.
 */
public record RetrievalExplanation(List<StageExplanation> stages) {

  public RetrievalExplanation {
    stages = List.copyOf(stages);
  }
}
