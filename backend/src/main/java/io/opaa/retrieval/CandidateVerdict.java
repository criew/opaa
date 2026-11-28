package io.opaa.retrieval;

import io.opaa.api.types.CandidateOutcome;
import io.opaa.api.types.RetrievalStageName;
import io.opaa.api.types.VerdictReason;
import java.util.List;
import org.springframework.ai.document.Document;

/**
 * What one stage did to one candidate and why, the smallest unit of the explanation protocol,
 * joinable across stages by {@code chunkId}. {@code listLabel} is {@code null} after fusion; {@code
 * rank} is 1-based (output position if kept, input position if dropped, {@code null} if the stage
 * does not rank); {@code value} is stage-internal and not comparable across stages or search
 * methods. For {@link RetrievalStageName#RANK_FUSION}, {@code contributions} add up to {@code
 * value}, else empty.
 */
public record CandidateVerdict(
    String chunkId,
    String documentKey,
    CandidateOutcome outcome,
    VerdictReason reason,
    String listLabel,
    Integer rank,
    Double value,
    List<FusionContribution> contributions) {

  public CandidateVerdict {
    contributions = contributions == null ? List.of() : List.copyOf(contributions);
  }

  /** A verdict without fusion contributions - every stage but the fusion. */
  public CandidateVerdict(
      String chunkId,
      String documentKey,
      CandidateOutcome outcome,
      VerdictReason reason,
      String listLabel,
      Integer rank,
      Double value) {
    this(chunkId, documentKey, outcome, reason, listLabel, rank, value, List.of());
  }

  public static CandidateVerdict of(
      Document document,
      CandidateOutcome outcome,
      VerdictReason reason,
      String listLabel,
      Integer rank,
      Double value) {
    return new CandidateVerdict(
        document.getId(), ChunkGroupingKey.of(document), outcome, reason, listLabel, rank, value);
  }

  /** A fusion verdict with the contribution of every list the candidate appeared in. */
  public static CandidateVerdict fused(
      Document document,
      CandidateOutcome outcome,
      VerdictReason reason,
      String listLabel,
      int rank,
      double value,
      List<FusionContribution> contributions) {
    return new CandidateVerdict(
        document.getId(),
        ChunkGroupingKey.of(document),
        outcome,
        reason,
        listLabel,
        rank,
        value,
        contributions);
  }
}
