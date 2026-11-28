package io.opaa.library;

import io.opaa.knowledge.LibraryFolder;
import java.util.List;
import java.util.UUID;

/**
 * A page of a library's documents, folder-aware (ADR-0020).
 *
 * @param folders the browsed folder's direct subfolders; empty while searching ({@code q} set).
 * @param breadcrumb the ancestor chain, root-first; empty at the root or while searching.
 * @param folderId the folder actually browsed; {@code null} while searching.
 */
public record LibraryDocumentPage(
    List<LibraryDocumentEntry> documents,
    int page,
    int size,
    long totalElements,
    List<LibraryFolderChild> folders,
    List<LibraryFolder> breadcrumb,
    UUID folderId) {}
