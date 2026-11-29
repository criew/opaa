package io.opaa.indexing.source.dropbox;

import io.opaa.api.types.IndexingRunMode;
import io.opaa.format.SupportedDocumentFormats;
import io.opaa.indexing.document.DocumentIngestService;
import io.opaa.indexing.filesync.FileSyncServices;
import io.opaa.indexing.filesync.FileSyncSettings;
import io.opaa.indexing.run.IndexingRun;
import io.opaa.indexing.run.IndexingRunTemplate;
import io.opaa.indexing.spi.ConnectorData;
import io.opaa.indexing.spi.FullSyncRhythm;
import io.opaa.indexing.spi.ListingOutcome;
import io.opaa.indexing.spi.RequestBudget;
import io.opaa.indexing.spi.ScanJournal;
import io.opaa.indexing.spi.SourceIndexingExecutor;
import io.opaa.indexing.spi.SourceSyncState;
import io.opaa.indexing.spi.VanishedDocumentPolicy;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.LibraryFolderService;
import io.opaa.knowledge.SourceType;
import io.opaa.sourceaccess.SourceRequestMeter;
import java.time.Clock;
import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.UUID;
import org.springframework.scheduling.annotation.Async;

/**
 * Runs a Dropbox library: a full sync that lists every folder and removes what it did not meet, or
 * a change run that reads each folder's change stream from its cursor. The change run is the
 * default while a full sync completed within the rhythm and every folder has a cursor.
 */
public class DropboxIndexingExecutor implements SourceIndexingExecutor {

  private final DropboxApiFactory apis;
  private final FullSyncRhythm rhythm;
  private final IndexingRunTemplate runTemplate;
  private final FileSyncServices fileSync;

  public DropboxIndexingExecutor(
      DropboxApiFactory apis,
      DocumentIngestService documentIngestService,
      DocumentRepository documentRepository,
      LibraryFolderService folderService,
      ScanJournal journal,
      FullSyncRhythm rhythm,
      Clock clock,
      IndexingRunTemplate runTemplate,
      SupportedDocumentFormats supportedFormats) {
    this.apis = apis;
    this.rhythm = rhythm;
    this.runTemplate = runTemplate;
    this.fileSync =
        new FileSyncServices(
            documentIngestService,
            documentRepository,
            folderService,
            journal,
            clock,
            supportedFormats);
  }

  @Override
  public SourceType sourceType() {
    return DropboxSourceConnector.TYPE;
  }

  @Override
  public Map<IndexingRunMode, VanishedDocumentPolicy> runModes() {
    return FileSyncServices.FULL_OR_CHANGES;
  }

  @Override
  public IndexingRunMode defaultRunMode(KnowledgeLibrary library, ConnectorData settings) {
    DropboxSettings dropboxSettings =
        FileSyncServices.storedOrNull(() -> DropboxSettings.stored(settings));
    if (dropboxSettings == null) {
      return IndexingRunMode.FULL;
    }
    return fileSync.changeRunWhileReadable(
        library,
        interval(dropboxSettings),
        state -> new LinkedHashSet<>(dropboxSettings.containerKeys()));
  }

  @Override
  @Async("indexingTaskExecutor")
  public void execute(UUID jobId, KnowledgeLibrary targetLibrary, IndexingRunMode runMode) {
    runTemplate.run(jobId, targetLibrary, runMode, this, run -> sync(run, runMode));
  }

  ListingOutcome sync(IndexingRun run, IndexingRunMode runMode) throws InterruptedException {
    DropboxSettings settings =
        FileSyncServices.requiredForRun(
            () -> DropboxSettings.stored(run.settings().connectorSettings()),
            "Die Bibliothek hat keine Dropbox-Ordner.");
    DropboxProperties properties = apis.properties();
    RequestBudget budget =
        new RequestBudget(new SourceRequestMeter(), properties.requestBudgetPerRun(), null);
    DropboxApi api = apis.open(run.settings(), run.credentials(), budget);
    run.recordRequestCost(budget.meter());
    SourceSyncState state = fileSync.journal().load(run.library().getId());
    return fileSync.sync(
        run,
        runMode,
        new FileSyncSettings(
            properties.maxFileSizeBytes(),
            properties.maxFilesPerRun(),
            properties.downloadConcurrency(),
            "dropbox-download-"),
        new DropboxWording(),
        state,
        new DropboxFileStore(api, settings, properties.pageSize()));
  }

  private Duration interval(DropboxSettings settings) {
    return rhythm.interval(
        DropboxSourceConnector.TYPE,
        DropboxSourceConnector.FULL_SYNC_INTERVAL,
        settings.fullSyncIntervalDays());
  }
}
