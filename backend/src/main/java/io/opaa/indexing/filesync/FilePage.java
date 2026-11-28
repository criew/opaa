package io.opaa.indexing.filesync;

import java.util.List;
import java.util.Map;

/**
 * One page of a container's listing; folders are named by hierarchy path, {@code ""} for the root.
 *
 * @param checkpoint where a later run {@linkplain FileStore#resume resumes}, or {@code null}; never
 *     a secret or an address, at most {@link #MAX_CHECKPOINT_LENGTH} characters kept
 * @param unchangedSubtrees folders skipped as unchanged per {@link FileStore#recall}; their stored
 *     documents count as present
 */
public record FilePage(
    List<FileEntry> entries,
    String next,
    String checkpoint,
    List<String> unchangedSubtrees,
    Map<String, String> listedSubtrees) {

  /** The longest checkpoint the core keeps; a longer one counts as none. */
  public static final int MAX_CHECKPOINT_LENGTH = 1_000_000;

  public FilePage {
    entries = List.copyOf(entries);
    unchangedSubtrees = unchangedSubtrees == null ? List.of() : List.copyOf(unchangedSubtrees);
    listedSubtrees = listedSubtrees == null ? Map.of() : Map.copyOf(listedSubtrees);
  }

  public FilePage(List<FileEntry> entries, String next) {
    this(entries, next, null, List.of(), Map.of());
  }

  public FilePage(List<FileEntry> entries, String next, String checkpoint) {
    this(entries, next, checkpoint, List.of(), Map.of());
  }

  public FilePage(
      List<FileEntry> entries,
      String next,
      List<String> unchangedSubtrees,
      Map<String, String> listedSubtrees) {
    this(entries, next, null, unchangedSubtrees, listedSubtrees);
  }
}
