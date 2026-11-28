package io.opaa.indexing.source.sharepoint;

import io.opaa.api.types.IndexingRunMode;
import io.opaa.indexing.filesync.FileAccessException;
import io.opaa.indexing.filesync.FileSync;
import io.opaa.indexing.filesync.FileSyncServices;
import io.opaa.indexing.filesync.FileSyncSettings;
import io.opaa.indexing.filesync.FileSyncWording;
import io.opaa.indexing.run.IndexingRun;
import io.opaa.indexing.spi.IndexingRunFailedException;
import io.opaa.indexing.spi.ListingOutcome;
import io.opaa.indexing.spi.RequestBudget;
import io.opaa.indexing.spi.SourceCredentialsRejectedException;
import io.opaa.indexing.spi.SourceSyncState;
import io.opaa.msgraph.GraphClient;
import io.opaa.sourceaccess.SourceRequestMeter;
import java.util.List;

/**
 * The run body every Graph drive executor shares: one budget and one {@link DriveFileStore} per
 * run, synced by {@link FileSync}, in full or from the change log. It never runs on its own - an
 * executor calls it from its own body, the only one {@code IndexingRunTemplate} admits.
 */
final class DriveRun {

  private final GraphConnections graphs;
  private final FileSyncServices fileSync;

  DriveRun(GraphConnections graphs, FileSyncServices fileSync) {
    this.graphs = graphs;
    this.fileSync = fileSync;
  }

  /** What a run asks Graph before its first request that names one of its drives. */
  @FunctionalInterface
  interface Admission {

    /** Admits every drive. */
    Admission ANY = graph -> {};

    /**
     * Refuses the whole run: a rejected token as {@link FileAccessException.CredentialsRejected},
     * anything else with the German reason as its message.
     */
    void require(GraphClient graph) throws FileAccessException, InterruptedException;
  }

  /** Which drives a run syncs, decided once it may ask Graph. */
  @FunctionalInterface
  interface Drives {

    /**
     * The drives of this run; {@code state} is the run's sync state, saved by the caller after. A
     * rejected token is {@link FileAccessException.CredentialsRejected}, anything else that refuses
     * the run carries the German reason as its message.
     */
    List<SharePointLibrary> of(GraphClient graph, SourceSyncState state)
        throws FileAccessException, InterruptedException;

    /** Whether {@link #of} may change {@code state}, which the run then saves first. */
    default boolean changesState() {
      return true;
    }
  }

  /** Drives fixed by the settings, without asking Graph. */
  private record Fixed(List<SharePointLibrary> drives) implements Drives {

    @Override
    public List<SharePointLibrary> of(GraphClient graph, SourceSyncState state) {
      return drives;
    }

    @Override
    public boolean changesState() {
      return false;
    }
  }

  /**
   * Syncs {@code drives} of {@code run}, each of the kind {@code rule} admits, once {@code
   * admission} let the run through; a refused run fails without touching its documents.
   */
  ListingOutcome sync(
      IndexingRun run,
      IndexingRunMode runMode,
      DriveRule rule,
      List<SharePointLibrary> drives,
      FileSyncWording wording,
      Admission admission)
      throws InterruptedException {
    return sync(run, runMode, rule, new Fixed(drives), wording, admission);
  }

  /** As above, with the drives {@code drives} decides once the run was admitted. */
  ListingOutcome sync(
      IndexingRun run,
      IndexingRunMode runMode,
      DriveRule rule,
      Drives drives,
      FileSyncWording wording,
      Admission admission)
      throws InterruptedException {
    SharePointProperties properties = graphs.properties();
    RequestBudget budget =
        new RequestBudget(
            new SourceRequestMeter(),
            properties.requestBudgetPerRun(),
            properties.maxThrottleWaitPerRun());
    GraphClient graph = graphs.open(run.settings(), run.credentials(), budget);
    run.recordRequestCost(budget.meter());
    SourceSyncState state = fileSync.journal().load(run.library().getId());
    List<SharePointLibrary> runDrives;
    try {
      admission.require(graph);
      runDrives = drives.of(graph, state);
    } catch (FileAccessException.CredentialsRejected e) {
      throw new SourceCredentialsRejectedException(e.getMessage(), e);
    } catch (FileAccessException e) {
      throw new IndexingRunFailedException(e.getMessage(), e);
    }
    if (drives.changesState()) {
      state = fileSync.journal().save(run.jobId(), state);
    }
    return fileSync.sync(
        run,
        runMode,
        new FileSyncSettings(
            properties.maxFileSizeBytes(),
            properties.maxFilesPerRun(),
            properties.downloadConcurrency(),
            rule.scheme() + "-download-"),
        wording,
        state,
        new DriveFileStore(rule, graph, budget.meter(), runDrives, properties.pageSize()));
  }
}
