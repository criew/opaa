package io.opaa.retrieval;

import io.opaa.api.types.CandidateOutcome;
import io.opaa.api.types.RetrievalStageName;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.ai.document.Document;

/**
 * One run's outcome; the explanation is always produced, keeping it is the caller's decision.
 *
 * @param searchQueries the queries run, in order: one without decomposition, up to {@link
 *     QueryProperties#maxSubQueries} with it; empty when the run halted before any search
 * @param searchNeeded {@code false} when decomposition found nothing to search; the run searched
 *     anyway
 */
public record RetrievalPipelineResult(
    List<Document> chunks,
    List<String> searchQueries,
    RetrievalExplanation explanation,
    boolean searchNeeded) {

  /**
   * Which sub-queries (1-based, the numbering of {@link #searchQueries}) each document the fusion
   * kept was found for, keyed by {@link ChunkGroupingKey}: every sub-query whose candidate list
   * held a chunk of the document without dropping it before the fusion. Read off the protocol, not
   * the fusion's contributions, because with the quota those name only the placing sub-query. Empty
   * when the fusion did not run.
   */
  public Map<String, Set<Integer>> subQueriesByDocument() {
    Map<String, Integer> subQueryByLabel = new HashMap<>();
    for (int i = 1; i <= searchQueries.size(); i++) {
      subQueryByLabel.put(RetrievalListLabel.VECTOR_SEARCH.format(i), i);
      subQueryByLabel.put(RetrievalListLabel.FULL_TEXT_SEARCH.format(i), i);
    }
    Set<String> keptByFusion = new HashSet<>();
    Map<String, Set<Integer>> found = new HashMap<>();
    for (StageExplanation stage : explanation.stages()) {
      for (CandidateVerdict verdict : stage.verdicts()) {
        if (verdict.outcome() == CandidateOutcome.DROPPED) {
          continue;
        }
        if (stage.stage() == RetrievalStageName.RANK_FUSION) {
          keptByFusion.add(verdict.documentKey());
          continue;
        }
        Integer subQuery = subQueryByLabel.get(verdict.listLabel());
        if (subQuery != null) {
          found.computeIfAbsent(verdict.documentKey(), key -> new TreeSet<>()).add(subQuery);
        }
      }
    }
    found.keySet().retainAll(keptByFusion);
    return found;
  }
}
