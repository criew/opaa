package io.opaa.retrieval.ranking;

import io.opaa.api.types.CandidateOutcome;
import io.opaa.api.types.RetrievalStageName;
import io.opaa.api.types.VerdictReason;
import io.opaa.retrieval.CandidateList;
import io.opaa.retrieval.CandidateVerdict;
import io.opaa.retrieval.QueryProperties;
import io.opaa.retrieval.RetrievalContext;
import io.opaa.retrieval.RetrievalNote;
import io.opaa.retrieval.RetrievalStage;
import io.opaa.retrieval.RetrievalState;
import io.opaa.retrieval.StageExplanation;
import io.opaa.retrieval.StageOutcome;
import io.opaa.retrieval.StageStatus;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.ai.document.Document;
import org.springframework.stereotype.Component;

/**
 * The {@link RetrievalStageName#MMR_SELECTION} stage: reorders each candidate list on its own by
 * {@link MmrSelector}, never narrowing; fusion enforces the budget. At {@link
 * QueryProperties#mmrLambda} {@code >= 1.0} it reports {@link StageStatus#DISABLED} and does not call
 * {@link ChunkEmbeddingLookup}. Below that, relevance scales differ between the two paths.
 */
@Component
public class MmrSelectionStage implements RetrievalStage {

  private final ChunkEmbeddingLookup chunkEmbeddingLookup;

  public MmrSelectionStage(ChunkEmbeddingLookup chunkEmbeddingLookup) {
    this.chunkEmbeddingLookup = chunkEmbeddingLookup;
  }

  @Override
  public RetrievalStageName name() {
    return RetrievalStageName.MMR_SELECTION;
  }

  @Override
  public StageOutcome apply(RetrievalContext context, RetrievalState state) {
    QueryProperties properties = context.queryProperties();
    int incoming = state.candidateCount();
    if (properties.mmrLambda() >= 1.0) {
      return new StageOutcome(
          state,
          StageExplanation.notRun(
              name(),
              StageStatus.DISABLED,
              incoming,
              incoming,
              RetrievalNote.MMR_LAMBDA_INACTIVE.format(properties.mmrLambda())));
    }

    Map<String, float[]> embeddings =
        chunkEmbeddingLookup.findByIds(
            state.candidatePool().stream().map(Document::getId).toList());
    List<CandidateList> reordered = new ArrayList<>(state.candidateLists().size());
    List<CandidateVerdict> verdicts = new ArrayList<>(incoming);
    for (CandidateList list : state.candidateLists()) {
      List<Document> ordered =
          MmrSelector.select(
              list.documents(), list.documents().size(), properties.mmrLambda(), embeddings);
      reordered.add(list.withDocuments(ordered));
      for (int i = 0; i < ordered.size(); i++) {
        Document candidate = ordered.get(i);
        verdicts.add(
            CandidateVerdict.of(
                candidate,
                CandidateOutcome.KEPT,
                VerdictReason.WITHIN_BUDGET,
                list.label(),
                i + 1,
                candidate.getScore()));
      }
    }

    return new StageOutcome(
        state.withCandidateLists(reordered),
        StageExplanation.executed(
            name(),
            incoming,
            incoming,
            verdicts,
            List.of(RetrievalNote.MMR_LAMBDA_ACTIVE.format(properties.mmrLambda()))));
  }
}
