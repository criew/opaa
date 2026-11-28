package io.opaa.externalaccess.token;

import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * The stored release of a library for external access, read per call via {@link
 * KnowledgeLibrary#isExternalAccessActive}, which treats a passed Befristung as gone at once, not
 * when the daily run records it.
 */
@Component
class ReleasedExternalAccessLibraries implements ExternalAccessLibraryRelease {

  private final KnowledgeLibraryRepository libraries;
  private final Clock clock;

  ReleasedExternalAccessLibraries(KnowledgeLibraryRepository libraries, Clock clock) {
    this.libraries = libraries;
    this.clock = clock;
  }

  @Override
  public List<KnowledgeLibrary> releasedLibrariesAmong(Collection<UUID> libraryIds) {
    if (libraryIds.isEmpty()) {
      return List.of();
    }
    Instant now = clock.instant();
    return libraries.findAllById(libraryIds).stream()
        .filter(library -> library.isExternalAccessActive(now))
        .toList();
  }
}
