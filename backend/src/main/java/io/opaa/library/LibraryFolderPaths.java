package io.opaa.library;

import io.opaa.knowledge.LibraryFolder;
import io.opaa.knowledge.LibraryFolderRepository;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Derives a folder's display path (e.g. {@code "Protokolle/2026"}) from the {@code parentFolderId}
 * chain, never stored (ADR-0020, Entscheidung 2). {@link #loadFoldersById} plus {@link
 * #pathOf(UUID, Map)} serve a page with one query; {@link #pathOf(LibraryFolderRepository, UUID)}
 * walks one chain row by row, bounded like {@code LibraryFolderService#depthOfParentChain}.
 */
final class LibraryFolderPaths {

  /**
   * Cycle guard for {@link #pathOf(LibraryFolderRepository, UUID)}'s walk, bounded at {@code
   * MAX_DEPTH + 1} like {@code LibraryFolderService#depthOfParentChain}, so a corrupted row fails
   * loudly.
   */
  private static final int MAX_WALK_DEPTH = 32;

  private LibraryFolderPaths() {}

  /** Every folder of {@code libraryId}, indexed by id - see the class Javadoc. */
  static Map<UUID, LibraryFolder> loadFoldersById(
      LibraryFolderRepository repository, UUID libraryId) {
    return repository.findByLibraryId(libraryId).stream()
        .collect(Collectors.toMap(LibraryFolder::getId, Function.identity()));
  }

  /**
   * The display path of {@code folderId} using an already-loaded {@code foldersById} map - {@code
   * null} for the library's root ({@code folderId == null}) or for a {@code folderId} missing from
   * the map (should not happen given {@code fk_documents_folder}'s {@code RESTRICT}, but a stale
   * read racing a delete is a display-only concern, not worth failing the whole response over).
   */
  static String pathOf(UUID folderId, Map<UUID, LibraryFolder> foldersById) {
    if (folderId == null) {
      return null;
    }
    Deque<String> segments = new ArrayDeque<>();
    UUID current = folderId;
    int depth = 0;
    while (current != null) {
      if (++depth > MAX_WALK_DEPTH) {
        return null;
      }
      LibraryFolder folder = foldersById.get(current);
      if (folder == null) {
        return null;
      }
      segments.addFirst(folder.getName());
      current = folder.getParentFolderId();
    }
    return String.join("/", segments);
  }

  /** One folder's path by walking {@code parentFolderId} via {@code repository.findById}. */
  static String pathOf(LibraryFolderRepository repository, UUID folderId) {
    if (folderId == null) {
      return null;
    }
    Deque<String> segments = new ArrayDeque<>();
    UUID current = folderId;
    int depth = 0;
    while (current != null) {
      if (++depth > MAX_WALK_DEPTH) {
        return null;
      }
      LibraryFolder folder = repository.findById(current).orElse(null);
      if (folder == null) {
        return null;
      }
      segments.addFirst(folder.getName());
      current = folder.getParentFolderId();
    }
    return String.join("/", segments);
  }
}
