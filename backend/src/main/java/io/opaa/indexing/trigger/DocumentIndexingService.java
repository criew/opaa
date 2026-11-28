package io.opaa.indexing.trigger;

import io.opaa.api.types.AssetRole;
import io.opaa.api.types.IndexingRunMode;
import io.opaa.auth.CurrentUser;
import io.opaa.common.ConflictException;
import io.opaa.common.ServiceUnavailableException;
import io.opaa.common.ValidationException;
import io.opaa.indexing.credentials.SourceConnectionResolver;
import io.opaa.indexing.document.TextRecognitionBlocks;
import io.opaa.indexing.job.IndexingJob;
import io.opaa.indexing.job.IndexingJobService;
import io.opaa.indexing.job.IndexingRunDetail;
import io.opaa.indexing.job.IndexingRunEvent;
import io.opaa.indexing.job.IndexingRunEventRepository;
import io.opaa.indexing.job.IndexingStatusView;
import io.opaa.indexing.job.JobTriggerSource;
import io.opaa.indexing.registry.IndexingSourceExecutorRegistry;
import io.opaa.indexing.run.DefaultRunModes;
import io.opaa.indexing.spi.SourceIndexingExecutor;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.LibraryAccessService;
import io.opaa.knowledge.SourceType;
import io.opaa.ratelimit.RefusedBeforeWork;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.core.task.TaskRejectedException;

/**
 * Triggers an indexing run of one library from its stored source configuration (ADR-0018); needs
 * only {@code EDITOR} on the library. Concurrency is per library, so runs of different libraries
 * execute in parallel.
 */
public class DocumentIndexingService {

  private final IndexingJobService indexingJobService;
  private final IndexingSourceExecutorRegistry executorRegistry;
  private final KnowledgeLibraryRepository libraryRepository;
  private final LibraryAccessService libraryAccessService;
  private final IndexingRunEventRepository indexingRunEventRepository;

  private final SourceConnectionResolver connectionResolver;
  private final DefaultRunModes defaultRunModes;

  /** Waiting and locked scans for the status; {@code null} where text recognition is absent. */
  private final TextRecognitionBlocks textRecognitionBlocks;

  public DocumentIndexingService(
      IndexingJobService indexingJobService,
      IndexingSourceExecutorRegistry executorRegistry,
      KnowledgeLibraryRepository libraryRepository,
      LibraryAccessService libraryAccessService,
      IndexingRunEventRepository indexingRunEventRepository,
      SourceConnectionResolver connectionResolver,
      DefaultRunModes defaultRunModes) {
    this(
        indexingJobService,
        executorRegistry,
        libraryRepository,
        libraryAccessService,
        indexingRunEventRepository,
        connectionResolver,
        defaultRunModes,
        null);
  }

  public DocumentIndexingService(
      IndexingJobService indexingJobService,
      IndexingSourceExecutorRegistry executorRegistry,
      KnowledgeLibraryRepository libraryRepository,
      LibraryAccessService libraryAccessService,
      IndexingRunEventRepository indexingRunEventRepository,
      SourceConnectionResolver connectionResolver,
      DefaultRunModes defaultRunModes,
      TextRecognitionBlocks textRecognitionBlocks) {
    this.textRecognitionBlocks = textRecognitionBlocks;
    this.connectionResolver = connectionResolver;
    this.defaultRunModes = defaultRunModes;
    this.indexingJobService = indexingJobService;
    this.executorRegistry = executorRegistry;
    this.libraryRepository = libraryRepository;
    this.libraryAccessService = libraryAccessService;
    this.indexingRunEventRepository = indexingRunEventRepository;
  }

  /**
   * Triggers a run for {@code libraryId}, in this order: resolve and authorize the library
   * (404/403), reject a {@code sourceType} without an executor (409), reject a second trigger while
   * a run is still in progress (409). That last check is an optimization; {@code startJob} closes
   * the TOCTOU gap in the database. A full executor queue is caught here and fails the job at once,
   * so the just-inserted row cannot stay {@code RUNNING} and the caller gets 503, not a 202.
   */
  public IndexingJob triggerIndexing(UUID libraryId, CurrentUser caller) {
    return triggerIndexing(libraryId, caller, null);
  }

  /**
   * Starts a manual run in {@code requestedRunMode}, or - when {@code null} - in the executor's own
   * default (ADR-0023, Entscheidung 4): the executor's own default for this library (the single
   * mode of a one-mode executor, the state-driven choice of the Confluence executor). A requested
   * mode the executor does not declare is a validation error naming the modes it does.
   */
  public IndexingJob triggerIndexing(
      UUID libraryId, CurrentUser caller, IndexingRunMode requestedRunMode) {
    KnowledgeLibrary targetLibrary =
        RefusedBeforeWork.check(() -> requireEditableLibrary(libraryId, caller));
    if (targetLibrary.isErasureRequested()) {
      throw new ConflictException("Die Bibliothek wird gelöscht und wird nicht mehr indiziert");
    }
    SourceIndexingExecutor executor = executorFor(targetLibrary.getSourceType());
    IndexingRunMode runMode = resolveRunMode(executor, targetLibrary, requestedRunMode);
    if (indexingJobService.isJobRunning(targetLibrary.getId(), targetLibrary.getOrganizationId())) {
      throw new ConflictException("Für diese Bibliothek läuft bereits ein Indizierungslauf");
    }
    var job =
        indexingJobService.startJob(
            targetLibrary.getId(),
            targetLibrary.getOrganizationId(),
            JobTriggerSource.MANUAL,
            runMode);
    try {
      executor.execute(job.getId(), targetLibrary, runMode);
    } catch (TaskRejectedException e) {
      indexingJobService.failJob(
          job.getId(), "Indizierungslauf abgelehnt: Kapazität derzeit erschöpft");
      throw new ServiceUnavailableException(
          "Indizierung derzeit nicht möglich, bitte später erneut versuchen", e);
    }
    return job;
  }

  /**
   * Triggers a scheduled run, called only by {@link LibraryIndexingScheduler}, without authorisation.
   * A conflict propagates as {@code startJob}'s 409. A locked or erasing library starts no run and
   * yields {@code null}.
   */
  public IndexingJob triggerScheduledIndexing(KnowledgeLibrary library) {
    if (library.isErasureRequested() || connectionResolver.isLocked(library)) {
      return null;
    }
    SourceIndexingExecutor executor = executorFor(library.getSourceType());
    IndexingRunMode runMode = resolveRunMode(executor, library, null);
    var job =
        indexingJobService.startJob(
            library.getId(), library.getOrganizationId(), JobTriggerSource.SCHEDULED, runMode);
    try {
      executor.execute(job.getId(), library, runMode);
    } catch (TaskRejectedException e) {
      indexingJobService.failJob(
          job.getId(), "Indizierungslauf abgelehnt: Kapazität derzeit erschöpft");
      throw new ServiceUnavailableException(
          "Indizierung derzeit nicht möglich, bitte später erneut versuchen", e);
    }
    return job;
  }

  /**
   * Current or last run of {@code libraryId} for anyone who can read the library; a caller without
   * grant gets 404, not 403 ({@link LibraryAccessService#requireRole}). {@link
   * IndexingStatusView#canSeeErrorDetail()} requires {@link AssetRole#MANAGER}.
   */
  public IndexingStatusView getStatus(UUID libraryId, CurrentUser caller) {
    UUID currentUserId = caller.id();
    boolean systemAdmin = caller.isSystemAdmin();
    KnowledgeLibrary library =
        libraryRepository.requireInOrganization(libraryId, caller.organizationId());
    libraryAccessService.requireRole(library, currentUserId, systemAdmin, AssetRole.VIEWER);
    boolean canSeeErrorDetail = libraryAccessService.canManage(library, currentUserId, systemAdmin);
    List<String> unlistedScopeKeys =
        indexingJobService
            .getLatestListingAssessment(libraryId, library.getOrganizationId())
            .map(IndexingJob::getUnlistedScopeKeys)
            .orElse(List.of());
    TextRecognitionBlocks.Counts scans =
        textRecognitionBlocks == null
            ? TextRecognitionBlocks.Counts.NOT_IN_FORCE
            : textRecognitionBlocks.counts(library.getId());
    return new IndexingStatusView(
        indexingJobService.getLatestJob(libraryId, library.getOrganizationId()),
        canSeeErrorDetail,
        unlistedScopeKeys,
        scans.pending(),
        scans.blocked());
  }

  /**
   * The last {@value IndexingJobService#MAX_RETAINED_RUNS_PER_LIBRARY} runs for {@code libraryId},
   * newest first, each with its protocol - unlike {@link #getStatus} this requires {@link
   * AssetRole#MANAGER}. An {@link IndexingRunEvent#getReference()} routinely carries the library's
   * own {@code sourcePath}/{@code sourceUrl}, so gating this at {@code canRead} would show a {@code
   * VIEWER} the server's internal filesystem layout or upstream URLs.
   */
  public List<IndexingRunDetail> getRecentRuns(UUID libraryId, CurrentUser caller) {
    KnowledgeLibrary library =
        libraryRepository.requireInOrganization(libraryId, caller.organizationId());
    libraryAccessService.requireRole(
        library, caller.id(), caller.isSystemAdmin(), AssetRole.MANAGER);
    return indexingJobService.getRecentJobs(libraryId, library.getOrganizationId()).stream()
        .map(
            job ->
                new IndexingRunDetail(
                    job, indexingRunEventRepository.findByJobIdOrderByCreatedAtAsc(job.getId())))
        .toList();
  }

  /**
   * The executor's declaration decides (ADR-0023, Entscheidung 4): a requested mode must be one it
   * supports; without a request the executor's own default for this library applies - the only mode
   * a one-mode executor knows, or for Confluence the mode its sync state calls for (a full run when
   * none completed yet, after a selection change or once the full-sync interval passed, incremental
   * otherwise), and a full run for a sync state of other settings ({@link DefaultRunModes}).
   */
  private IndexingRunMode resolveRunMode(
      SourceIndexingExecutor executor, KnowledgeLibrary library, IndexingRunMode requested) {
    Set<IndexingRunMode> supported = executor.runModes().keySet();
    if (requested == IndexingRunMode.EVENT) {
      // ADR-0027, Entscheidung 3: the event run is bound to its trigger - only a notification
      // knows which keys to check
      throw new ValidationException(
          "Betriebsart EVENT wird nur durch eine Ereignisbenachrichtigung gestartet, nicht von"
              + " Hand oder nach Zeitplan");
    }
    if (requested != null) {
      if (!supported.contains(requested)) {
        throw new ValidationException(
            "Betriebsart "
                + requested
                + " ist für Bibliotheken vom Typ "
                + library.getSourceType()
                + " nicht verfügbar; möglich: "
                + supported.stream()
                    .filter(mode -> mode != IndexingRunMode.EVENT)
                    .sorted()
                    .map(Enum::name)
                    .collect(Collectors.joining(", ")));
      }
      return requested;
    }
    return defaultRunModes.of(executor, library);
  }

  /**
   * The executor of {@code sourceType}'s run (ADR-0017/ADR-0018). A type without a run - {@code
   * UPLOAD} - is refused with a German 409, not a 400: the library itself is a perfectly valid
   * target, it simply has nothing to run.
   */
  private SourceIndexingExecutor executorFor(SourceType sourceType) {
    return executorRegistry
        .find(sourceType)
        .orElseThrow(
            () ->
                new ConflictException(
                    "Für " + sourceType + "-Bibliotheken gibt es keinen Indizierungslauf"));
  }

  /**
   * Resolves and authorizes the run's target library: it must resolve within the caller's own
   * organization (otherwise 404, indistinguishable from a library that does not exist - the
   * organization boundary must not leak even that), and the caller must hold at least {@link
   * AssetRole#EDITOR} (otherwise 403). {@link LibraryAccessService#requireRole} is always called
   * with {@code systemAdmin = false}, so the real grant formula decides, unconditionally.
   */
  private KnowledgeLibrary requireEditableLibrary(UUID libraryId, CurrentUser caller) {
    KnowledgeLibrary library =
        libraryRepository.requireInOrganization(libraryId, caller.organizationId());
    libraryAccessService.requireRole(library, caller.id(), false, AssetRole.EDITOR);
    return library;
  }
}
