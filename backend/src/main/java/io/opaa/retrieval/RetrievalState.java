package io.opaa.retrieval;

import io.opaa.api.types.RetrievalStageName;
import io.opaa.metadata.MetadataFilter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.filter.Filter;

/**
 * Immutable state one stage hands the next. {@code candidatePool} is the run's ceiling: only search
 * stages extend it, so document completion never reaches past the permission filter. The metadata
 * filter is always AND-ed to {@code libraryFilter}, never widening it; its vocabulary snapshot is
 * read once per run. {@code relevanceCut} and {@code guaranteedChunkIds} bind later stages: nothing
 * cut returns, guaranteed chunks are never cut or evicted, only the rerank model may drop them.
 */
public record RetrievalState(
    List<String> searchQueries,
    Filter.Expression libraryFilter,
    MetadataFilter metadataFilter,
    Filter.Expression metadataFilterExpression,
    List<String> metadataFilterVocabularyCodes,
    List<CandidateList> candidateLists,
    List<Document> candidatePool,
    boolean halted,
    boolean searchNeeded,
    Map<String, Double> selectionScores,
    RelevanceCut relevanceCut,
    Set<String> guaranteedChunkIds) {

  public RetrievalState {
    searchQueries = List.copyOf(searchQueries);
    metadataFilter = metadataFilter == null ? MetadataFilter.NONE : metadataFilter;
    metadataFilterVocabularyCodes =
        metadataFilterVocabularyCodes == null
            ? List.of()
            : List.copyOf(metadataFilterVocabularyCodes);
    candidateLists = List.copyOf(candidateLists);
    candidatePool = List.copyOf(candidatePool);
    selectionScores = selectionScores == null ? Map.of() : Map.copyOf(selectionScores);
    guaranteedChunkIds =
        guaranteedChunkIds == null
            ? Set.of()
            : Collections.unmodifiableSet(new LinkedHashSet<>(guaranteedChunkIds));
  }

  /** The state a run starts in: no queries, no filter, no candidates. */
  public static RetrievalState initial() {
    return new RetrievalState(
        List.of(),
        null,
        MetadataFilter.NONE,
        null,
        List.of(),
        List.of(),
        List.of(),
        false,
        true,
        Map.of(),
        null,
        Set.of());
  }

  public RetrievalState withSearchQueries(List<String> queries) {
    return new RetrievalState(
        queries,
        libraryFilter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        candidateLists,
        candidatePool,
        halted,
        searchNeeded,
        selectionScores,
        relevanceCut,
        guaranteedChunkIds);
  }

  public RetrievalState withLibraryFilter(Filter.Expression filter) {
    return new RetrievalState(
        searchQueries,
        filter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        candidateLists,
        candidatePool,
        halted,
        searchNeeded,
        selectionScores,
        relevanceCut,
        guaranteedChunkIds);
  }

  /**
   * Carries the metadata filter into the run, in both forms the two search paths need plus the
   * vocabulary snapshot they were built over - what {@link RetrievalStageName#METADATA_FILTER}
   * does. The permission filter is untouched.
   */
  public RetrievalState withMetadataFilter(
      MetadataFilter filter, Filter.Expression expression, List<String> vocabularyCodes) {
    return new RetrievalState(
        searchQueries,
        libraryFilter,
        filter,
        expression,
        vocabularyCodes,
        candidateLists,
        candidatePool,
        halted,
        searchNeeded,
        selectionScores,
        relevanceCut,
        guaranteedChunkIds);
  }

  /**
   * Replaces the lists in flight without touching {@link #candidatePool} - what every stage after
   * the search stages does.
   */
  public RetrievalState withCandidateLists(List<CandidateList> lists) {
    return new RetrievalState(
        searchQueries,
        libraryFilter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        lists,
        candidatePool,
        halted,
        searchNeeded,
        selectionScores,
        relevanceCut,
        guaranteedChunkIds);
  }

  /** Records the relevance cutoff's decision; the lists in flight stay as they are. */
  public RetrievalState withRelevanceCut(RelevanceCut cut) {
    return new RetrievalState(
        searchQueries,
        libraryFilter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        candidateLists,
        candidatePool,
        halted,
        searchNeeded,
        selectionScores,
        cut,
        guaranteedChunkIds);
  }

  /** Records the chunks the fusion guaranteed; the lists in flight stay as they are. */
  public RetrievalState withGuaranteedChunkIds(Set<String> chunkIds) {
    return new RetrievalState(
        searchQueries,
        libraryFilter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        candidateLists,
        candidatePool,
        halted,
        searchNeeded,
        selectionScores,
        relevanceCut,
        chunkIds);
  }

  /** Replaces the scores of the selection; the lists in flight stay as they are. */
  public RetrievalState withSelectionScores(Map<String, Double> scores) {
    return new RetrievalState(
        searchQueries,
        libraryFilter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        candidateLists,
        candidatePool,
        halted,
        searchNeeded,
        scores,
        relevanceCut,
        guaranteedChunkIds);
  }

  /**
   * Adds newly searched lists and extends the pool by exactly their contents - the only way the
   * pool ever grows, and therefore the only place a stage may introduce a candidate the run did not
   * hold before.
   */
  public RetrievalState withSearchResults(List<CandidateList> lists) {
    List<CandidateList> mergedLists = new ArrayList<>(candidateLists);
    mergedLists.addAll(lists);
    List<Document> extendedPool = new ArrayList<>(candidatePool);
    lists.forEach(list -> extendedPool.addAll(list.documents()));
    return new RetrievalState(
        searchQueries,
        libraryFilter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        mergedLists,
        extendedPool,
        halted,
        searchNeeded,
        selectionScores,
        relevanceCut,
        guaranteedChunkIds);
  }

  /**
   * How many candidates are currently in flight, counted across all lists - the number a stage
   * reports as its incoming count. Counts a chunk once per list it appears in, because that is what
   * the lists hold before fusion deduplicates them.
   */
  public int candidateCount() {
    return candidateLists.stream().mapToInt(list -> list.documents().size()).sum();
  }

  /**
   * The filter a search stage must apply, or an {@link IllegalStateException} - a search without a
   * permission filter is not a degraded mode this pipeline has.
   */
  public Filter.Expression requiredLibraryFilter() {
    if (libraryFilter == null) {
      throw new IllegalStateException(
          "no permission filter in the pipeline state: a search stage ran before "
              + RetrievalStageName.SEARCH_SCOPE
              + ", which would search without a rights filter");
    }
    return libraryFilter;
  }

  /** Marks the run as finished early; every remaining stage is recorded as not reached. */
  public RetrievalState haltRun() {
    return new RetrievalState(
        searchQueries,
        libraryFilter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        candidateLists,
        candidatePool,
        true,
        searchNeeded,
        selectionScores,
        relevanceCut,
        guaranteedChunkIds);
  }

  /**
   * Records that the message has nothing to search for. Neither halts the run nor touches a query:
   * the classification can be wrong, and a misjudged question must keep its search.
   */
  public RetrievalState withoutSearchNeed() {
    return new RetrievalState(
        searchQueries,
        libraryFilter,
        metadataFilter,
        metadataFilterExpression,
        metadataFilterVocabularyCodes,
        candidateLists,
        candidatePool,
        halted,
        false,
        selectionScores,
        relevanceCut,
        guaranteedChunkIds);
  }

  /**
   * The current selection as one list: the single list in flight, or, with fusion switched off (a
   * benchmark variant), the lists concatenated in order and deduplicated by chunk id, uncapped.
   */
  public List<Document> selection() {
    if (candidateLists.isEmpty()) {
      return List.of();
    }
    if (candidateLists.size() == 1) {
      return candidateLists.get(0).documents();
    }
    Set<String> seenChunkIds = new LinkedHashSet<>();
    List<Document> collapsed = new ArrayList<>();
    for (CandidateList list : candidateLists) {
      for (Document document : list.documents()) {
        if (seenChunkIds.add(document.getId())) {
          collapsed.add(document);
        }
      }
    }
    return List.copyOf(collapsed);
  }
}
