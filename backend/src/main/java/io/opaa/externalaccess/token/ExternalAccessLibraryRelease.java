package io.opaa.externalaccess.token;

import io.opaa.knowledge.KnowledgeLibrary;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * The release of a knowledge library for external access (ADR-0035, Entscheidung 4) as this package
 * needs it: which libraries carry a release valid right now. Stored in {@code io.opaa.library}.
 */
public interface ExternalAccessLibraryRelease {

  /**
   * The libraries among {@code libraryIds} whose release is in force now, asked per call so a
   * withdrawn release leaves every token's view at once. Returns the rows, not only ids.
   */
  List<KnowledgeLibrary> releasedLibrariesAmong(Collection<UUID> libraryIds);

  /** The ids of {@link #releasedLibrariesAmong} - what the intersection of a scope needs. */
  default Set<UUID> releasedAmong(Collection<UUID> libraryIds) {
    return releasedLibrariesAmong(libraryIds).stream()
        .map(KnowledgeLibrary::getId)
        .collect(Collectors.toUnmodifiableSet());
  }
}
