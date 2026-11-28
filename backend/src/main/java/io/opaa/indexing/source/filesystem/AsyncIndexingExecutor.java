package io.opaa.indexing.source.filesystem;

import io.opaa.api.types.IndexingRunMode;
import io.opaa.format.DocumentService;
import io.opaa.format.SupportedDocumentFormats;
import io.opaa.indexing.document.DocumentIngest;
import io.opaa.indexing.document.DocumentIngestResult;
import io.opaa.indexing.document.DocumentIngestService;
import io.opaa.indexing.job.IndexingEventCategory;
import io.opaa.indexing.job.RejectedDocumentReporter;
import io.opaa.indexing.run.IndexingRun;
import io.opaa.indexing.run.IndexingRunTemplate;
import io.opaa.indexing.run.ReconcilingAttachmentAccess;
import io.opaa.indexing.spi.IndexingRunFailedException;
import io.opaa.indexing.spi.ListingOutcome;
import io.opaa.indexing.spi.SourceFolderMirror;
import io.opaa.indexing.spi.SourceFolderPath;
import io.opaa.indexing.spi.SourceIndexingExecutor;
import io.opaa.indexing.spi.VanishedDocumentPolicy;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.LibraryFolderService;
import io.opaa.knowledge.SourceType;
import io.opaa.sourceaccess.FilesystemPathAllowlist;
import io.opaa.sourceaccess.LoggedName;
import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;

/**
 * Runs for {@link FilesystemSourceConnector#TYPE} (ADR-0017) over {@link
 * KnowledgeLibrary#getSourcePath()} (ADR-0018), mirroring folders (ADR-0020). Excluded paths are
 * not part of the source. Every found file is present; folders are pruned after reconciliation. An
 * unreadable entry keeps its documents ({@link ListingOutcome.CompleteExcept}); a missing or
 * unlistable {@code sourcePath} fails the run.
 */
public class AsyncIndexingExecutor implements SourceIndexingExecutor {

  private static final Logger log = LoggerFactory.getLogger(AsyncIndexingExecutor.class);

  private final DocumentService documentService;
  private final DocumentIngestService documentIngestService;
  private final FilesystemPathAllowlist filesystemAllowlist;
  private final LibraryFolderService folderService;
  private final IndexingRunTemplate runTemplate;
  private final SupportedDocumentFormats supportedFormats;

  public AsyncIndexingExecutor(
      DocumentService documentService,
      DocumentIngestService documentIngestService,
      FilesystemPathAllowlist filesystemAllowlist,
      LibraryFolderService folderService,
      IndexingRunTemplate runTemplate,
      SupportedDocumentFormats supportedFormats) {
    this.documentService = documentService;
    this.documentIngestService = documentIngestService;
    this.filesystemAllowlist = filesystemAllowlist;
    this.folderService = folderService;
    this.runTemplate = runTemplate;
    this.supportedFormats = supportedFormats;
  }

  @Override
  public SourceType sourceType() {
    return FilesystemSourceConnector.TYPE;
  }

  @Override
  public Map<IndexingRunMode, VanishedDocumentPolicy> runModes() {
    // ADR-0023, Entscheidung 4: one mode only, "vollständig auflistend".
    return Map.of(IndexingRunMode.FULL, VanishedDocumentPolicy.REMOVE_ON_ABSENCE);
  }

  @Override
  @Async("indexingTaskExecutor")
  public void execute(UUID jobId, KnowledgeLibrary targetLibrary, IndexingRunMode runMode) {
    runTemplate.run(jobId, targetLibrary, runMode, this, this::indexDirectory);
  }

  private ListingOutcome indexDirectory(IndexingRun run) throws IOException, InterruptedException {
    KnowledgeLibrary targetLibrary = run.library();
    // ADR-0018 Entscheidung 6: re-checked at run time, not only at library creation/update time -
    // the operator-configured allowlist can be narrowed after a FILESYSTEM library was created.
    if (!filesystemAllowlist.isAllowed(targetLibrary.getSourcePath())) {
      log.warn(
          "Refusing to index library {}: sourcePath {} is outside the configured filesystem"
              + " allowlist",
          targetLibrary.getId(),
          targetLibrary.getSourcePath());
      run.events()
          .record(
              IndexingEventCategory.ALLOWLIST,
              "Verzeichnispfad liegt außerhalb der vom Betrieb freigegebenen Verzeichnisse",
              targetLibrary.getSourcePath());
      throw new IndexingRunFailedException(
          "sourcePath liegt außerhalb der vom Betrieb freigegebenen Verzeichnisse - der Lauf"
              + " wurde nicht gestartet");
    }

    // normalize()/toAbsolutePath(): every file's own file.toAbsolutePath().toString() is its
    // document key, so a sourcePath that is not in canonical form would re-key the library's
    // documents on every run.
    Path documentDir = Path.of(targetLibrary.getSourcePath()).toAbsolutePath().normalize();
    FilesystemExclusions exclusions =
        FilesystemExclusions.of(FilesystemSourceSettings.of(run.settings().connectorSettings()));
    DocumentService.DiscoveredFiles discovered =
        documentService.discoverFiles(documentDir, supportedFormats, exclusions::excludes);
    List<Path> files = discovered.supported();
    log.info(
        "Discovered {} files in {}, {} of them indexable",
        discovered.totalFound(),
        documentDir,
        files.size());

    // Rejected documents are part of the job, not invisible: they count towards the total, are
    // reported as skipped, and each one becomes its own UNSUPPORTED_FORMAT event.
    for (Path rejected : discovered.rejected()) {
      run.events()
          .record(
              IndexingEventCategory.UNSUPPORTED_FORMAT,
              "Dateiformat wird nicht unterstützt",
              rejected.getFileName().toString());
    }
    run.progress()
        .addSkipped(
            RejectedDocumentReporter.reportRejected(
                FilesystemSourceConnector.TYPE,
                documentDir.toString(),
                discovered.rejected().stream().map(p -> p.getFileName().toString()).toList(),
                supportedFormats));

    // A file whose own extension does not match its detected content is still indexed - only
    // reported, never rejected or silently reinterpreted.
    for (DocumentService.FormatMismatch mismatch : discovered.mismatches()) {
      run.events()
          .record(
              IndexingEventCategory.FORMAT_MISMATCH,
              "Dateiendung passt nicht zum erkannten Inhalt (erkannt: "
                  + mismatch.detectedExtension()
                  + ")",
              mismatch.file().getFileName().toString());
    }

    for (Path unreadable : discovered.unreadable()) {
      run.events()
          .record(
              IndexingEventCategory.UNREACHABLE,
              "Nicht lesbar, übersprungen",
              documentDir.relativize(unreadable).toString());
    }

    run.progress().setTotal(discovered.totalFound());
    run.progress().report();

    ReconcilingAttachmentAccess attachmentAccess = run.attachmentAccess();
    var folderMirror = new SourceFolderMirror(folderService, targetLibrary);
    LoggedName names = targetLibrary.loggedNames();

    for (Path file : files) {
      String fileName = file.getFileName().toString();
      String filePath = file.toAbsolutePath().toString();
      run.markPresent(filePath);
      try {
        log.info("Processing: {}", names.of(fileName));
        UUID folderId = materializeFolder(documentDir, file, folderMirror, names);
        folderMirror.markSeen(folderId);
        DocumentIngestResult result =
            documentIngestService.ingest(
                DocumentIngest.localFile(targetLibrary, file).folder(folderId).build(),
                attachmentAccess);
        if (run.recordOutcome(result, fileName)) {
          run.markReprocessed(filePath);
          log.info("Indexing completed: {}", names.of(fileName));
        }
      } catch (Exception e) {
        IndexingRun.rethrowRunEnding(e);
        run.recordFailure(fileName, e);
      }
      run.progress().report();
    }
    // "physically found", not "indexable": an unsupported-format file is still present at the
    // source and must not be treated as vanished.
    for (Path rejected : discovered.rejected()) {
      run.markPresent(rejected.toAbsolutePath().toString());
    }
    run.afterReconciliation(reconciled -> folderMirror.prune());
    // What lies below an unreadable entry is unknown, so absence there proves nothing: its known
    // documents are kept unless excluded, everything else is reconciled.
    if (!discovered.unreadable().isEmpty()) {
      UnreadableAreas unreadableAreas = new UnreadableAreas(discovered.unreadable());
      return ListingOutcome.completeExcept(
          discovered.unreadable().size(),
          key -> unreadableAreas.test(key) && !exclusions.excludesDocument(documentDir, key));
    }
    return ListingOutcome.complete();
  }

  /**
   * Materialises the folder of {@code file}'s directory under {@code documentDir} via {@link
   * SourceFolderMirror} (cached per directory). Both paths are absolute and normalised and the walk
   * never follows links, so a {@link Path#startsWith} guard suffices.
   *
   * @return {@code null} for the root, a file outside {@code documentDir}, or a rejected directory
   *     name
   */
  private UUID materializeFolder(
      Path documentDir, Path file, SourceFolderMirror folderMirror, LoggedName names) {
    Path normalizedFile = file.toAbsolutePath().normalize();
    if (!normalizedFile.startsWith(documentDir)) {
      log.warn(
          "File {} does not sit under its library's sourcePath {} after normalization - leaving"
              + " it at the library root",
          names.of(normalizedFile),
          documentDir);
      return null;
    }
    Path relativeDir = documentDir.relativize(normalizedFile).getParent();
    if (relativeDir == null) {
      return null;
    }
    List<String> segments = new ArrayList<>();
    for (Path part : relativeDir) {
      segments.add(part.toString());
    }
    // uncapped: a real directory tree is free to nest deeper than the folder limit
    SourceFolderPath path = SourceFolderPath.of(segments);
    if (path.rejected()) {
      log.warn(
          "Cannot map directory segment \"{}\" of {} to a folder name - leaving the document at"
              + " the library root",
          names.of(path.rejectedSegment()),
          names.of(normalizedFile));
      return null;
    }
    return folderMirror.folderFor(path.segments());
  }
}
