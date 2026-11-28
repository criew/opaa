package io.opaa.indexing.filesync;

import io.opaa.indexing.spi.SourceFolderPath;
import io.opaa.knowledge.SourceDocumentContext;
import java.util.Objects;

/**
 * One file as a listing, a single check or a change reports it.
 *
 * @param id the file's identity within {@code container} for {@link FileStore#head}/{@link
 *     FileStore#fetch}
 * @param size in bytes, {@code -1} when unknown before the download
 * @param changeMarker compared before any download; {@code null} stores {@link
 *     FetchedFile#changeMarker()} instead
 * @param exclusion why the entry is not fetched, {@code null} for an ordinary file
 */
public record FileEntry(
    FileContainer container,
    String id,
    String filePath,
    String fileName,
    SourceFolderPath folder,
    SourceDocumentContext context,
    long size,
    String changeMarker,
    String mediaType,
    Exclusion exclusion) {

  public FileEntry {
    Objects.requireNonNull(container, "container");
    Objects.requireNonNull(id, "id");
    Objects.requireNonNull(filePath, "filePath");
    Objects.requireNonNull(fileName, "fileName");
    Objects.requireNonNull(folder, "folder");
    Objects.requireNonNull(context, "context");
    if (fileName.isEmpty() && exclusion == null) {
      throw new IllegalArgumentException("an entry without a file name needs an exclusion");
    }
  }
}
