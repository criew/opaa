package io.opaa.knowledge;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LibraryFolderRepository extends JpaRepository<LibraryFolder, UUID> {

  /**
   * The direct subfolders of {@code parentFolderId}, name ascending for a stable listing order;
   * always called with a non-null id, the root has {@code findByLibraryIdAndParentFolderIdIsNull}.
   */
  List<LibraryFolder> findByLibraryIdAndParentFolderIdOrderByNameAsc(
      UUID libraryId, UUID parentFolderId);

  /**
   * The root-level counterpart to {@link #findByLibraryIdAndParentFolderIdOrderByNameAsc} - the
   * direct subfolders of a library's root, used by {@code KnowledgeLibraryService#listDocuments} to
   * build the {@code folders} array of a root-scoped listing. Name ascending, same reasoning as the
   * sibling method above.
   */
  List<LibraryFolder> findByLibraryIdAndParentFolderIdIsNullOrderByNameAsc(UUID libraryId);

  /**
   * Every folder of a library in one query, for {@code LibraryFolderPaths#loadFoldersById}; the
   * folder tree is small and depth-bounded ({@link LibraryFolderService#MAX_DEPTH}).
   */
  List<LibraryFolder> findByLibraryId(UUID libraryId);

  long countByLibraryId(UUID libraryId);

  /**
   * Root-level half of the folder name conflict check (409): exact, case-sensitive, a pre-flight
   * for the partial unique index {@code uk_library_folders_root_name}.
   */
  Optional<LibraryFolder> findByLibraryIdAndParentFolderIdIsNullAndName(
      UUID libraryId, String name);

  /** The non-root counterpart of {@link #findByLibraryIdAndParentFolderIdIsNullAndName}. */
  Optional<LibraryFolder> findByLibraryIdAndParentFolderIdAndName(
      UUID libraryId, UUID parentFolderId, String name);

  /**
   * Excludes {@code excludedFolderId} from the root-level conflict check - used by {@link
   * LibraryFolderService#renameFolder}, where the folder being renamed is itself allowed to keep
   * its current name (a no-op rename) without tripping over its own row.
   */
  Optional<LibraryFolder> findByLibraryIdAndParentFolderIdIsNullAndNameAndIdNot(
      UUID libraryId, String name, UUID excludedFolderId);

  /** The non-root counterpart of {@link #findByLibraryIdAndParentFolderIdIsNullAndNameAndIdNot}. */
  Optional<LibraryFolder> findByLibraryIdAndParentFolderIdAndNameAndIdNot(
      UUID libraryId, UUID parentFolderId, String name, UUID excludedFolderId);
}
