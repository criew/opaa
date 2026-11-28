package io.opaa.retrieval;

import io.opaa.metadata.MetadataFilter;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.messages.Message;
import org.springframework.stereotype.Component;

/**
 * The one entrance into the {@link RetrievalPipeline} for {@code QueryService} and {@code
 * SearchService}, so both share decomposition, search, fusion, reranking and permission filter
 * (ADR-0035). {@code searchScope} is taken as given; the caller resolves it.
 */
@Component
public class KnowledgeRetrieval {

  private static final Logger log = LoggerFactory.getLogger(KnowledgeRetrieval.class);

  private final RetrievalPipeline retrievalPipeline;
  private final RetrievalContextFactory retrievalContextFactory;

  public KnowledgeRetrieval(
      RetrievalPipeline retrievalPipeline, RetrievalContextFactory retrievalContextFactory) {
    this.retrievalPipeline = retrievalPipeline;
    this.retrievalContextFactory = retrievalContextFactory;
  }

  /**
   * Runs the whole pipeline over {@code searchScope}; the chunks come back in the order and count
   * the answer prompt would be built from. The explanation protocol is not read here - the
   * administration's diagnosis and the evaluation harness run the pipeline themselves and keep it.
   */
  public RetrievalPipelineResult retrieve(
      String question,
      List<Message> conversationHistory,
      List<String> conversationNote,
      Set<UUID> searchScope,
      MetadataFilter metadataFilter) {
    RetrievalPipelineResult result =
        retrievalPipeline.run(
            retrievalContextFactory.contextFor(
                question, conversationHistory, conversationNote, searchScope, metadataFilter));
    // Only for a run that actually searched: a "0 chunks across 0 search queries" line would
    // read like a failed retrieval rather than a run halted before any search.
    if (!result.searchQueries().isEmpty()) {
      log.debug(
          "Retrieved {} relevant chunks across {} search quer{}",
          result.chunks().size(),
          result.searchQueries().size(),
          result.searchQueries().size() == 1 ? "y" : "ies");
    }
    return result;
  }

  /**
   * Runs the pipeline over {@code searchScope} with {@code searchQuery} searched as given, without
   * conversation window and without the sub-question decomposition - the search of a tool call of
   * the agent loop, whose model formulates the query itself. Everything else is the pipeline of
   * {@link #retrieve}: the same search paths, fusion, reranking and permission filter.
   */
  public RetrievalPipelineResult retrieveAsGiven(
      String searchQuery, Set<UUID> searchScope, MetadataFilter metadataFilter) {
    return retrievalPipeline.run(
        retrievalContextFactory.contextAsGiven(searchQuery, searchScope, metadataFilter));
  }
}
