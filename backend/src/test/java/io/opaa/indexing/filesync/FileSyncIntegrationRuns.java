package io.opaa.indexing.filesync;

import io.opaa.api.types.IndexingRunMode;
import io.opaa.indexing.credentials.LibrarySourceConnectionResolver;
import io.opaa.indexing.document.DocumentIngestService;
import io.opaa.indexing.job.IndexingEventCategory;
import io.opaa.indexing.job.IndexingJob;
import io.opaa.indexing.job.IndexingJobRepository;
import io.opaa.indexing.job.IndexingJobService;
import io.opaa.indexing.job.IndexingRunEvent;
import io.opaa.indexing.job.IndexingRunEventRepository;
import io.opaa.indexing.job.JobTriggerSource;
import io.opaa.indexing.maintenance.StaleDocumentCleanupService;
import io.opaa.indexing.run.IndexingRunTemplate;
import io.opaa.indexing.spi.ConnectorData;
import io.opaa.indexing.spi.ScanJournal;
import io.opaa.indexing.spi.SourceIndexingExecutor;
import io.opaa.indexing.spi.SourceSyncState;
import io.opaa.indexing.spi.SourceSyncStateRepository;
import io.opaa.indexing.spi.VanishedDocumentPolicy;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.LibraryFolderService;
import io.opaa.knowledge.LibraryStorageQuotaService;
import io.opaa.knowledge.SourceType;
import io.opaa.organization.Organization;
import io.opaa.test.ProductionDocumentFormats;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Full runs of a {@link FileSync} over an {@link InMemoryFileStore} through the real run template,
 * document path and schema. Carries no context annotation: each subclass names its signature.
 */
abstract class FileSyncIntegrationRuns {

  @Autowired IndexingJobService indexingJobService;
  @Autowired IndexingJobRepository indexingJobRepository;
  @Autowired IndexingRunEventRepository eventRepository;
  @Autowired DocumentRepository documentRepository;
  @Autowired LibraryFolderService folderService;
  @Autowired StaleDocumentCleanupService cleanupService;
  @Autowired SourceSyncStateRepository syncStateRepository;
  @Autowired ScanJournal scanJournal;

  /** One full run of {@code library} over {@code store}; returns the finished job. */
  IndexingJob run(
      KnowledgeLibrary library,
      InMemoryFileStore store,
      DocumentIngestService documentIngestService,
      LibraryStorageQuotaService quota,
      FileSyncSettings settings) {
    IndexingJob job =
        indexingJobService.startJob(
            library.getId(),
            Organization.DEFAULT_ID,
            JobTriggerSource.MANUAL,
            IndexingRunMode.FULL);
    IndexingRunTemplate template =
        new IndexingRunTemplate(
            indexingJobService,
            eventRepository,
            cleanupService,
            documentRepository,
            quota,
            new LibrarySourceConnectionResolver(),
            Clock.systemUTC());
    SourceSyncState state =
        syncStateRepository
            .findByLibraryId(library.getId())
            .orElseGet(() -> new SourceSyncState(library.getId()));
    template.run(
        job.getId(),
        library,
        IndexingRunMode.FULL,
        fullRunsOf(library.getSourceType()),
        frame -> {
          frame.recordRequestCost(store.meter());
          try (FileSync sync =
              new FileSync(
                  frame,
                  store,
                  settings,
                  FileSyncHarness.WORDING,
                  documentIngestService,
                  documentRepository,
                  folderService,
                  state,
                  scanJournal,
                  Clock.systemUTC(),
                  ProductionDocumentFormats.supportedFormats())) {
            return sync.run();
          }
        });
    return indexingJobRepository.findById(job.getId()).orElseThrow();
  }

  /** The rejections of {@code job} that name a file. */
  List<IndexingRunEvent> rejectionsOf(IndexingJob job) {
    return eventRepository.findByJobIdOrderByCreatedAtAsc(job.getId()).stream()
        .filter(event -> event.getCategory() == IndexingEventCategory.REJECTED)
        .filter(event -> event.getReference() != null)
        .toList();
  }

  /** An executor of {@code type} that only offers full runs removing what vanished. */
  private static SourceIndexingExecutor fullRunsOf(SourceType type) {
    return new SourceIndexingExecutor() {
      @Override
      public Map<IndexingRunMode, VanishedDocumentPolicy> runModes() {
        return Map.of(IndexingRunMode.FULL, VanishedDocumentPolicy.REMOVE_ON_ABSENCE);
      }

      @Override
      public IndexingRunMode defaultRunMode(KnowledgeLibrary library, ConnectorData settings) {
        return IndexingRunMode.FULL;
      }

      @Override
      public SourceType sourceType() {
        return type;
      }

      @Override
      public void execute(UUID jobId, KnowledgeLibrary targetLibrary, IndexingRunMode mode) {}
    };
  }
}
