package io.opaa.retrieval;

import io.opaa.api.types.RetrievalStageName;
import io.opaa.metadata.MetadataFilter;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.ai.chat.messages.Message;

/**
 * Immutable input of one retrieval run; the permission scope it starts with applies to every
 * search. {@code searchScope} is taken as given; {@code conversationNote} holds only {@code RAHMEN}
 * points (ADR-0031), empty outside a persisted chat; {@code metadataFilter} is never derived from the
 * question. {@code rerankAvailability} is decided once per run so every stage sees the same answer;
 * every construction must state it.
 */
public record RetrievalContext(
    String question,
    List<Message> conversationHistory,
    List<String> conversationNote,
    Set<UUID> searchScope,
    MetadataFilter metadataFilter,
    QueryProperties queryProperties,
    RerankAvailability rerankAvailability) {

  public RetrievalContext {
    conversationHistory = List.copyOf(conversationHistory);
    conversationNote = List.copyOf(conversationNote);
    searchScope = Set.copyOf(searchScope);
    metadataFilter = metadataFilter == null ? MetadataFilter.NONE : metadataFilter;
  }

  /**
   * A run without a Gesprächsnotiz - what a query outside a persisted chat, the administration's
   * diagnosis and the single-question evaluation path all have. Kept as a constructor rather than
   * left to each caller to pass {@code List.of()}, so the note stays one named concept.
   */
  public RetrievalContext(
      String question,
      List<Message> conversationHistory,
      Set<UUID> searchScope,
      MetadataFilter metadataFilter,
      QueryProperties queryProperties,
      RerankAvailability rerankAvailability) {
    this(
        question,
        conversationHistory,
        List.of(),
        searchScope,
        metadataFilter,
        queryProperties,
        rerankAvailability);
  }

  /**
   * The same run with reranking taken out of the picture - used by {@link RetrievalPipeline} when
   * {@link RetrievalStageName#RERANK} is switched off for that pipeline, so the fusion cannot widen
   * its budget for a stage that will never restore the {@code top-k} cap.
   */
  RetrievalContext withoutReranking() {
    return rerankAvailability == RerankAvailability.SWITCHED_OFF
        ? this
        : new RetrievalContext(
            question,
            conversationHistory,
            conversationNote,
            searchScope,
            metadataFilter,
            queryProperties,
            RerankAvailability.SWITCHED_OFF);
  }

  /**
   * Whether {@link RetrievalStageName#RERANK} actually reranks in this run: the model role must be
   * usable and the candidate window must be non-zero. Both halves are needed - the role expresses
   * the installation's intent and readiness, the window the retrieval parameter.
   */
  public boolean rerankActive() {
    return rerankAvailability == RerankAvailability.USABLE
        && queryProperties.rerankCandidateCount() > 0;
  }

  /**
   * The number of candidates {@link RetrievalStageName#RANK_FUSION} keeps of the fused list: the
   * rerank candidate window while reranking is active, {@code top-k} otherwise. No stage before the
   * fusion narrows a list, so the fusion always sees every {@code fetch-k} candidate. The cap is
   * restored either way, because {@link RetrievalStageName#RERANK} never hands on more than {@code
   * top-k}, including when the endpoint fails mid-run.
   */
  public int candidateBudget() {
    return rerankActive()
        ? Math.max(queryProperties.topK(), queryProperties.rerankCandidateCount())
        : queryProperties.topK();
  }
}
