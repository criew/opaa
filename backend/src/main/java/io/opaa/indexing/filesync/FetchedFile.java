package io.opaa.indexing.filesync;

import java.nio.file.Path;

/**
 * A downloaded or exported file: the temporary file <b>the caller deletes</b>.
 *
 * @param changeMarker the transfer's change feature, stored when the listing had none
 * @param fileName format-deciding name when another format was fetched, {@code null} for the listed
 */
public record FetchedFile(Path file, long size, String changeMarker, String fileName, String note) {

  public FetchedFile(Path file, long size, String changeMarker) {
    this(file, size, changeMarker, null, null);
  }
}
