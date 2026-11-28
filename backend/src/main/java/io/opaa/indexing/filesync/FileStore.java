package io.opaa.indexing.filesync;

import io.opaa.sourceaccess.SourceRequestMeter;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * The port a file connector implements for {@link FileSync}: one open connection per run, bound to
 * one library and closed with the run. Every failure surfaces as a {@link FileAccessException}; a
 * request over the run's budget is refused with {@link
 * io.opaa.indexing.job.RequestBudgetExhaustedException} before it is sent. The store owns
 * credentials, listing, identity, folder chain and change feature; it knows nothing of documents.
 */
public interface FileStore extends AutoCloseable {

  /** The configured containers, in configuration order. */
  List<FileContainer> containers();

  /**
   * Folder markers of the last complete full sync for {@code container}, handed over before its
   * first page; ignored by default. Contract: a folder's marker changes whenever anything in or
   * below it changes, and a folder may be reported unchanged only when its marker equals the one
   * handed over for exactly its path.
   */
  default void recall(FileContainer container, Map<String, String> subtreeMarkers) {}

  /**
   * One page of {@code container}'s files from {@code continuation} ({@code null} first). Every
   * file appears on exactly one page unless it lies in a {@link FilePage#unchangedSubtrees()}
   * folder.
   *
   * @throws FileAccessException.ContainerUnlistable when the container cannot be listed completely
   */
  FilePage list(FileContainer container, String continuation)
      throws FileAccessException, InterruptedException;

  /**
   * The first page after an earlier run's {@code checkpoint}; later pages follow via {@link #list}.
   * It holds every file not delivered up to the checkpoint; {@link #recall} is called before.
   *
   * @throws FileAccessException.CheckpointExpired when the checkpoint no longer applies
   */
  default FilePage resume(FileContainer container, String checkpoint)
      throws FileAccessException, InterruptedException {
    throw new FileAccessException.CheckpointExpired(
        "Der Fortsetzungspunkt wird nicht mehr angenommen.");
  }

  /** What proves a file gone after a full sync over several runs ({@link AbsenceProof}). */
  default AbsenceProof absenceProof() {
    return AbsenceProof.SINGLE_RUN;
  }

  /**
   * The current state of one file - for a reported change, or for an entry whose name says nothing
   * about its format, when the {@link FileEntry#mediaType()} decides. An entry with {@link
   * Exclusion.Deselected} is skipped without a download and without counting as present.
   *
   * @throws FileAccessException.Gone when the file no longer exists
   */
  FileEntry head(FileContainer container, String id)
      throws FileAccessException, InterruptedException;

  /**
   * Downloads or exports {@code entry} into a temporary file <b>the caller deletes</b>, capped at
   * {@code maxBytes} while streaming - a partial file never survives.
   *
   * @throws FileAccessException.TooLarge when the file exceeds {@code maxBytes}
   */
  FetchedFile fetch(FileEntry entry, long maxBytes)
      throws FileAccessException, InterruptedException;

  /** The store's change log, empty for a store that only lists. */
  default Optional<ChangeFeed> changes() {
    return Optional.empty();
  }

  /** What this store did so far: requests, throttles, bytes. */
  SourceRequestMeter meter();

  @Override
  void close();
}
