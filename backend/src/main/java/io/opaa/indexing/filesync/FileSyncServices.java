package io.opaa.indexing.filesync;

import io.opaa.api.types.IndexingRunMode;
import io.opaa.format.SupportedDocumentFormats;
import io.opaa.indexing.document.DocumentIngestService;
import io.opaa.indexing.run.IndexingRun;
import io.opaa.indexing.spi.IndexingRunFailedException;
import io.opaa.indexing.spi.ListingOutcome;
import io.opaa.indexing.spi.ScanJournal;
import io.opaa.indexing.spi.SourceSyncState;
import io.opaa.indexing.spi.VanishedDocumentPolicy;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.LibraryFolderService;
import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Supplier;

/**
 * The core services every {@link FileSync} of a file-store executor takes, and the steps such an
 * executor shares around it: reading its stored settings, choosing the default run mode and running
 * one sync over a store it opened for the run.
 */
public record FileSyncServices(
    DocumentIngestService documentIngestService,
    DocumentRepository documentRepository,
    LibraryFolderService folderService,
    ScanJournal journal,
    Clock clock,
    SupportedDocumentFormats supportedFormats) {

  /** The run modes of a store without a change log: full syncs only. */
  public static final Map<IndexingRunMode, VanishedDocumentPolicy> FULL_ONLY =
      Map.of(IndexingRunMode.FULL, VanishedDocumentPolicy.REMOVE_ON_ABSENCE);

  /** The run modes of a store with a change log: full syncs and change runs. */
  public static final Map<IndexingRunMode, VanishedDocumentPolicy> FULL_OR_CHANGES =
      Map.of(
          IndexingRunMode.FULL,
          VanishedDocumentPolicy.REMOVE_ON_ABSENCE,
          IndexingRunMode.INCREMENTAL,
          VanishedDocumentPolicy.KEEP_ON_ABSENCE);

  /** A sync of {@code run} over {@code store}; {@code run} adopts {@code state}. */
  public FileSync open(
      IndexingRun run,
      FileStore store,
      FileSyncSettings settings,
      FileSyncWording wording,
      SourceSyncState state) {
    return new FileSync(
        run,
        store,
        settings,
        wording,
        documentIngestService,
        documentRepository,
        folderService,
        state,
        journal,
        clock,
        supportedFormats);
  }

  /**
   * Runs one sync of {@code run} over {@code store} - from the change log for {@link
   * IndexingRunMode#INCREMENTAL}, else in full - and closes sync and store, also when opening the
   * sync fails. {@code store} comes last, so no argument evaluated after it can leave it open.
   */
  public ListingOutcome sync(
      IndexingRun run,
      IndexingRunMode runMode,
      FileSyncSettings settings,
      FileSyncWording wording,
      SourceSyncState state,
      FileStore store)
      throws InterruptedException {
    try (store;
        FileSync sync = open(run, store, settings, wording, state)) {
      return runMode == IndexingRunMode.INCREMENTAL ? sync.runChanges() : sync.run();
    }
  }

  /**
   * {@link IndexingRunMode#INCREMENTAL} while the library's sync state can read every stream {@code
   * streams} names from it within {@code interval}, else {@link IndexingRunMode#FULL}; {@code
   * streams} may answer {@code null} for "not known yet".
   */
  public IndexingRunMode changeRunWhileReadable(
      KnowledgeLibrary library, Duration interval, Function<SourceSyncState, Set<String>> streams) {
    return journal
        .find(library.getId())
        .filter(
            state -> {
              Set<String> names = streams.apply(state);
              return names != null && state.canReadChanges(names, interval, clock.instant());
            })
        .map(state -> IndexingRunMode.INCREMENTAL)
        .orElse(IndexingRunMode.FULL);
  }

  /** The settings {@code read} answers, {@code null} when it fails or finds none. */
  public static <T> T storedOrNull(Supplier<T> read) {
    try {
      return read.get();
    } catch (RuntimeException e) {
      return null;
    }
  }

  /**
   * The settings {@code read} answers for a run; a failing read fails the run with its message,
   * none with {@code absent}.
   */
  public static <T> T requiredForRun(Supplier<T> read, String absent) {
    T settings;
    try {
      settings = read.get();
    } catch (RuntimeException e) {
      throw new IndexingRunFailedException(e.getMessage());
    }
    if (settings == null) {
      throw new IndexingRunFailedException(absent);
    }
    return settings;
  }
}
