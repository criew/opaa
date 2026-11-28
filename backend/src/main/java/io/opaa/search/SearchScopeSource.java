package io.opaa.search;

import io.opaa.auth.CurrentUser;

/**
 * The effective view of one request (ADR-0035): the searchable libraries and, for a token call, the
 * token id. Exactly one implementation, {@code ExternalAccessSearchScopeSource}, evaluated per
 * call; a conditional second one must not exist, as the wrong winner would serve a token call the
 * person's full readable set.
 */
public interface SearchScopeSource {

  /**
   * The effective view for {@code caller} right now. Never widened beyond what {@code caller} may
   * read: a narrowing factor can only ever remove libraries.
   */
  SearchRequestScope scopeFor(CurrentUser caller);
}
