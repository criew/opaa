package io.opaa.retrieval.search;

import io.opaa.api.types.RetrievalStageName;
import io.opaa.indexing.chunk.EmbeddingIndexState;
import io.opaa.retrieval.CandidateList;
import io.opaa.retrieval.CandidateVerdict;
import io.opaa.retrieval.QueryProperties;
import io.opaa.retrieval.RetrievalContext;
import io.opaa.retrieval.RetrievalListLabel;
import io.opaa.retrieval.RetrievalNote;
import io.opaa.retrieval.RetrievalStage;
import io.opaa.retrieval.RetrievalState;
import io.opaa.retrieval.SearchPath;
import io.opaa.retrieval.StageExplanation;
import io.opaa.retrieval.StageOutcome;
import io.opaa.retrieval.StageStatus;
import io.opaa.retrieval.scope.MetadataFilterExpressions;
import io.opaa.retrieval.scope.SearchScopeStage;
import java.util.ArrayList;
import java.util.List;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.filter.Filter;
import org.springframework.stereotype.Component;

/**
 * The {@link RetrievalStageName#VECTOR_SEARCH} stage: one {@link VectorChunkSearch} per query with the
 * scope's permission filter and {@link QueryProperties#similarityThreshold}; short lists are noted.
 * Without search queries it searches and records the bare question. While the index is stale ({@link
 * EmbeddingIndexState}) it searches nothing and reports {@link StageStatus#UNAVAILABLE}.
 */
@Component
public class VectorSearchStage implements RetrievalStage {

  private final VectorChunkSearch vectorChunkSearch;
  private final EmbeddingIndexState indexState;

  public VectorSearchStage(VectorChunkSearch vectorChunkSearch, EmbeddingIndexState indexState) {
    this.vectorChunkSearch = vectorChunkSearch;
    this.indexState = indexState;
  }

  @Override
  public RetrievalStageName name() {
    return RetrievalStageName.VECTOR_SEARCH;
  }

  @Override
  public StageOutcome apply(RetrievalContext context, RetrievalState state) {
    // The permission filter is the outer condition; the metadata filter can only ever remove from
    // what it allows - see MetadataFilterExpressions#subordinateTo.
    Filter.Expression filter =
        MetadataFilterExpressions.subordinateTo(
            state.requiredLibraryFilter(), state.metadataFilterExpression());
    QueryProperties properties = context.queryProperties();
    List<String> searchQueries = SearchStageSupport.searchQueriesOrQuestion(context, state);
    if (!indexState.isVectorSearchAvailable()) {
      // Question and chunks would be embedded by different models: no list beats a wrong one.
      int inFlight = state.candidateCount();
      return new StageOutcome(
          SearchStageSupport.withRecordedSearchQueries(state, searchQueries),
          StageExplanation.notRun(
              name(),
              StageStatus.UNAVAILABLE,
              inFlight,
              inFlight,
              RetrievalNote.VECTOR_SEARCH_SUSPENDED.format()));
    }

    List<CandidateList> lists = new ArrayList<>(searchQueries.size());
    List<CandidateVerdict> verdicts = new ArrayList<>();
    List<String> shortListNotes = new ArrayList<>();
    for (int i = 0; i < searchQueries.size(); i++) {
      String label = listLabel(i);
      List<Document> candidates =
          vectorChunkSearch.similaritySearch(
              SearchRequest.builder()
                  .query(searchQueries.get(i))
                  .topK(properties.fetchK())
                  .similarityThreshold(properties.similarityThreshold())
                  .filterExpression(filter)
                  .build());
      lists.add(new CandidateList(label, candidates, SearchPath.VECTOR, i + 1));
      verdicts.addAll(SearchStageSupport.retrievalVerdicts(label, candidates));
      if (candidates.size() < properties.fetchK()) {
        shortListNotes.add(
            RetrievalNote.VECTOR_SEARCH_SHORT_LIST.format(
                label, candidates.size(), properties.fetchK()));
      }
    }

    RetrievalState searched = SearchStageSupport.withRecordedSearchQueries(state, searchQueries);
    int retrieved = lists.stream().mapToInt(list -> list.documents().size()).sum();
    List<String> notes = new ArrayList<>();
    notes.add(RetrievalNote.VECTOR_SEARCH_LISTS.format(searchQueries.size()));
    notes.add(RetrievalNote.FETCH_K.format(properties.fetchK()));
    notes.add(RetrievalNote.SIMILARITY_THRESHOLD.format(properties.similarityThreshold()));
    notes.addAll(shortListNotes);
    if (!state.metadataFilter().isEmpty()) {
      List<Document> all = lists.stream().flatMap(list -> list.documents().stream()).toList();
      notes.add(
          RetrievalNote.METADATA_FILTER_NO_VALUE_CANDIDATES.format(
              MetadataFilterExpressions.countKeptWithoutValue(state.metadataFilter(), all),
              all.size()));
    }
    return new StageOutcome(
        searched.withSearchResults(lists),
        StageExplanation.executed(name(), 0, retrieved, verdicts, notes));
  }

  static String listLabel(int searchQueryIndex) {
    return RetrievalListLabel.VECTOR_SEARCH.format(searchQueryIndex + 1);
  }
}
