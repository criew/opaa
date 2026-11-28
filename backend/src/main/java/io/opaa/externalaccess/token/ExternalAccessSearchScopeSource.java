package io.opaa.externalaccess.token;

import io.opaa.auth.CurrentUser;
import io.opaa.knowledge.LibraryAccessService;
import io.opaa.search.SearchRequestScope;
import io.opaa.search.SearchScopeSource;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * The effective view of one search request (ADR-0035, Entscheidung 5), the only {@link
 * SearchScopeSource}: a token call gets rights ∩ release ∩ selection ∩ switch plus the token as
 * quota key; every other request every readable library and no key. The branch is decided by {@link
 * CurrentUser#accessTokenId()} alone, never by request or thread.
 */
@Component
public class ExternalAccessSearchScopeSource implements SearchScopeSource {

  private final LibraryAccessService libraryAccess;
  private final ExternalAccessTokenScopeService tokenScope;

  public ExternalAccessSearchScopeSource(
      LibraryAccessService libraryAccess, ExternalAccessTokenScopeService tokenScope) {
    this.libraryAccess = libraryAccess;
    this.tokenScope = tokenScope;
  }

  @Override
  public SearchRequestScope scopeFor(CurrentUser caller) {
    UUID tokenId = caller.accessTokenId();
    if (tokenId == null) {
      return SearchRequestScope.ofPerson(
          libraryAccess.readableLibraryIds(caller.id(), caller.organizationId()));
    }
    return new SearchRequestScope(tokenScope.effectiveLibraryIds(tokenId), tokenId);
  }
}
