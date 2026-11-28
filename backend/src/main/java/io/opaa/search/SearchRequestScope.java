package io.opaa.search;

import java.util.Set;
import java.util.UUID;

/**
 * What one request may see and under which quota it counts.
 *
 * @param accessTokenId the token the request arrived on, {@code null} for a signed-in person; the
 *     key of the per-token quota and the only identifier the mass-retrieval alert names.
 */
public record SearchRequestScope(Set<UUID> libraryIds, UUID accessTokenId) {

  public SearchRequestScope {
    libraryIds = libraryIds == null ? Set.of() : Set.copyOf(libraryIds);
  }

  public static SearchRequestScope ofPerson(Set<UUID> libraryIds) {
    return new SearchRequestScope(libraryIds, null);
  }
}
