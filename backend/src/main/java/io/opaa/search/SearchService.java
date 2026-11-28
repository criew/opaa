package io.opaa.search;

import io.opaa.auth.CurrentUser;
import io.opaa.chat.SearchScopeResolver;
import io.opaa.chat.SearchedLibraryRef;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.metadata.MetadataFilter;
import io.opaa.metadata.MetadataFilterValidator;
import io.opaa.retrieval.KnowledgeRetrieval;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.ai.document.Document;
import org.springframework.stereotype.Service;

/**
 * Hits instead of an answer (ADR-0035): the retrieval {@code QueryService} answers from, as
 * passages. Resolves no scope ({@link SearchScopeSource}), ranks nothing ({@link
 * KnowledgeRetrieval}), never touches {@code vector_store}, generates nothing. Not transactional,
 * as the retrieval includes a model round trip.
 */
@Service
public class SearchService {

  private final KnowledgeRetrieval knowledgeRetrieval;
  private final SearchScopeSource searchScopeSource;
  private final SearchScopeResolver searchScopeResolver;
  private final MetadataFilterValidator metadataFilterValidator;
  private final SearchHitAssembler hitAssembler;
  private final SearchProperties properties;
  private final AccessTokenQuota quota;
  private final MassRetrievalAlarm alarm;
  private final KnowledgeLibraryRepository libraries;

  public SearchService(
      KnowledgeRetrieval knowledgeRetrieval,
      SearchScopeSource searchScopeSource,
      SearchScopeResolver searchScopeResolver,
      MetadataFilterValidator metadataFilterValidator,
      SearchHitAssembler hitAssembler,
      SearchProperties properties,
      AccessTokenQuota quota,
      MassRetrievalAlarm alarm,
      KnowledgeLibraryRepository libraries) {
    this.knowledgeRetrieval = knowledgeRetrieval;
    this.searchScopeSource = searchScopeSource;
    this.searchScopeResolver = searchScopeResolver;
    this.metadataFilterValidator = metadataFilterValidator;
    this.hitAssembler = hitAssembler;
    this.properties = properties;
    this.quota = quota;
    this.alarm = alarm;
    this.libraries = libraries;
  }

  /**
   * The libraries of {@code caller}'s effective view (id, name, description), sorted by name, from
   * the same {@link SearchScopeSource} as the search; backs MCP {@code list_libraries}. Counts
   * against the token quota and the channel alert.
   */
  public List<SearchableLibrary> libraries(CurrentUser caller) {
    SearchRequestScope scope = searchScopeSource.scopeFor(caller);
    quota.requireWithinQuota(scope.accessTokenId());
    alarm.record(caller.organizationId(), scope.accessTokenId());
    return librariesOf(scope);
  }

  /**
   * The same effective view for the MCP tool descriptions on every {@code tools/list}. Counts
   * against the quota ({@code /mcp} lies outside the {@code /api/*} rate limit), but not the
   * mass-retrieval alert.
   */
  public List<SearchableLibrary> librariesForDescription(CurrentUser caller) {
    SearchRequestScope scope = searchScopeSource.scopeFor(caller);
    quota.requireWithinQuota(scope.accessTokenId());
    return librariesOf(scope);
  }

  private List<SearchableLibrary> librariesOf(SearchRequestScope scope) {
    if (scope.libraryIds().isEmpty()) {
      return List.of();
    }
    return libraries.findAllById(scope.libraryIds()).stream()
        .map(
            library ->
                new SearchableLibrary(library.getId(), library.getName(), library.getDescription()))
        .sorted(Comparator.comparing(SearchableLibrary::name, String.CASE_INSENSITIVE_ORDER))
        .toList();
  }

  /**
   * The hits for {@code question} within {@code caller}'s effective view, narrowed to {@code
   * requestedLibraryIds} when given - intersected, never widened, so a referenced but unreachable
   * library simply yields nothing. {@code requestedMaxHits} is capped server-side rather than
   * rejected. An unknown Dokumentart code or an unknown library field in {@code metadataFilter} is
   * a caller error (400), never silently a filter that matches nothing.
   */
  public SearchOutcome search(
      CurrentUser caller,
      String question,
      List<UUID> requestedLibraryIds,
      MetadataFilter requestedMetadataFilter,
      Integer requestedMaxHits) {
    SearchRequestScope scope = searchScopeSource.scopeFor(caller);
    // Both are no-ops for a signed-in person: the quota is the token's, and the alert watches the
    // external-access channel, not the web interface.
    quota.requireWithinQuota(scope.accessTokenId());
    alarm.record(caller.organizationId(), scope.accessTokenId());
    Set<UUID> effectiveView = scope.libraryIds();
    // The one search without a space: the view itself, or the requested libraries within it.
    Set<UUID> searchScope =
        searchScopeResolver.resolveViewScope(requestedLibraryIds, effectiveView);
    MetadataFilter metadataFilter = validated(effectiveView, requestedMetadataFilter);

    List<SearchedLibraryRef> searchedLibraries = namesOf(searchScope);
    if (searchScope.isEmpty()) {
      // No search at all rather than a search over nothing - the same short circuit the query
      // takes, and the reason an empty view is indistinguishable from an empty result.
      return new SearchOutcome(List.of(), searchedLibraries);
    }

    List<Document> chunks =
        knowledgeRetrieval
            .retrieve(question, List.of(), List.of(), searchScope, metadataFilter)
            .chunks();
    int limit = Math.min(properties.effectiveMaxHits(requestedMaxHits), chunks.size());
    return new SearchOutcome(
        hitAssembler.assemble(chunks.subList(0, limit), searchScope, scope.accessTokenId() == null),
        searchedLibraries);
  }

  /**
   * The libraries the search actually ran against, by name and sorted - resolved from the effective
   * scope, never from the request, so the line reflects permissions exactly as the search did.
   */
  private List<SearchedLibraryRef> namesOf(Set<UUID> searchScope) {
    if (searchScope.isEmpty()) {
      return List.of();
    }
    return libraries.findAllById(searchScope).stream()
        .map(library -> new SearchedLibraryRef(library.getId(), library.getName()))
        .sorted(Comparator.comparing(SearchedLibraryRef::name, String.CASE_INSENSITIVE_ORDER))
        .toList();
  }

  private MetadataFilter validated(Set<UUID> effectiveView, MetadataFilter filter) {
    if (filter == null || filter.isEmpty()) {
      return MetadataFilter.NONE;
    }
    return metadataFilterValidator.validate(filter, effectiveView);
  }
}
