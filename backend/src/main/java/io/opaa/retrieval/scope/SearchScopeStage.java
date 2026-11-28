package io.opaa.retrieval.scope;

import io.opaa.api.types.RetrievalStageName;
import io.opaa.indexing.chunk.VectorChunkStore;
import io.opaa.retrieval.RetrievalContext;
import io.opaa.retrieval.RetrievalNote;
import io.opaa.retrieval.RetrievalStage;
import io.opaa.retrieval.RetrievalState;
import io.opaa.retrieval.StageExplanation;
import io.opaa.retrieval.StageOutcome;
import io.opaa.retrieval.StageStatus;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.ai.vectorstore.filter.Filter;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.stereotype.Component;

/**
 * The {@link RetrievalStageName#SEARCH_SCOPE} stage: turns the caller-resolved scope into the {@code
 * library_id IN (...)} filter inside every search query; resolves no permissions and cannot be
 * switched off. An empty scope halts the run; later stages are reported {@link
 * StageStatus#NOT_REACHED}.
 */
@Component
public class SearchScopeStage implements RetrievalStage {

  @Override
  public RetrievalStageName name() {
    return RetrievalStageName.SEARCH_SCOPE;
  }

  @Override
  public boolean switchable() {
    return false;
  }

  @Override
  public StageOutcome apply(RetrievalContext context, RetrievalState state) {
    Set<UUID> searchScope = context.searchScope();
    if (searchScope.isEmpty()) {
      return new StageOutcome(
          state.haltRun(),
          StageExplanation.executed(
              name(), 0, 0, List.of(), List.of(RetrievalNote.SEARCH_SCOPE_EMPTY.format())));
    }
    return new StageOutcome(
        state.withLibraryFilter(libraryFilter(searchScope)),
        StageExplanation.executed(
            name(),
            0,
            0,
            List.of(),
            List.of(
                RetrievalNote.SEARCH_SCOPE.format(
                    searchScope.size(), searchScope.size() == 1 ? "library" : "libraries"),
                RetrievalNote.SEARCH_SCOPE_PERMISSION_FILTER.format())));
  }

  /**
   * Builds the filter expression. Static and package-private so the invariant "the filter is built
   * exactly once, from the scope the run was started with" can be asserted directly in a test.
   */
  static Filter.Expression libraryFilter(Set<UUID> searchScope) {
    List<Object> libraryIdValues =
        searchScope.stream().map(UUID::toString).map(Object.class::cast).toList();
    return new FilterExpressionBuilder()
        .in(VectorChunkStore.LIBRARY_ID_METADATA_KEY, libraryIdValues)
        .build();
  }
}
