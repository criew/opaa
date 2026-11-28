package io.opaa.indexing.document;

import io.opaa.compliance.DataFlow;
import io.opaa.format.SupportedDocumentFormats;
import io.opaa.indexing.attachment.AttachmentAccess;
import io.opaa.indexing.attachment.AttachmentLimits;
import io.opaa.indexing.attachment.AttachmentOutcome;
import io.opaa.indexing.attachment.AttachmentProfile;
import io.opaa.indexing.attachment.AttachmentProperties;
import io.opaa.indexing.attachment.AttachmentSource;
import io.opaa.indexing.job.IndexingEventCategory;
import io.opaa.indexing.job.RunEndingFailures;
import io.opaa.knowledge.LibraryStorageQuotaService;
import io.opaa.knowledge.SourceType;
import io.opaa.outbound.ProxyRefusal;
import io.opaa.security.TargetAddressValidator;
import io.opaa.sourceaccess.BoundedDownloader;
import io.opaa.sourceaccess.LoggedName;
import io.opaa.sourceaccess.RedirectFollowingFetcher;
import io.opaa.sourceaccess.RequestPoliteness;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Indexes a parent's attachments into their own {@link io.opaa.knowledge.Document} rows (ADR-0022,
 * Entscheidungen 3 und 4), independent of any connector. An attachment failure never propagates; it
 * is logged, skipped and marks {@link AttachmentAccess#markDeferred()}; run-ending failures pass
 * through ({@link RunEndingFailures#rethrow}). Each attachment counts exactly once on {@link
 * AttachmentAccess#progress()} as {@code PROCESSED}, {@code SKIPPED} or {@code FAILED}.
 */
@DataFlow("source-attachment")
public class AttachmentIndexer {

  private static final Logger log = LoggerFactory.getLogger(AttachmentIndexer.class);

  /**
   * How many levels of attachment-in-attachment recursion the current thread is at - {@code null}
   * outside of any {@link #indexAll} call. An attachment whose own pipeline reports further {@code
   * discoveredAttachments} (e.g. a nested {@code .eml}) re-enters this class synchronously, through
   * {@code DocumentIngestService#ingest}'s own attachment handling, on the same thread. The depth
   * cutoff is this class's alone (ADR-0022, Entscheidung 6), never a pipeline's.
   */
  private static final ThreadLocal<Integer> RECURSION_DEPTH = new ThreadLocal<>();

  /**
   * What the attachments below the current root document have used of {@link
   * AttachmentProperties#maxPerRoot()} and {@link AttachmentProperties#maxBytesPerRoot()}, over
   * every level of nesting; set and removed together with {@link #RECURSION_DEPTH}.
   */
  private static final ThreadLocal<RootBudget> ROOT_BUDGET = new ThreadLocal<>();

  private final BoundedDownloader attachmentDownloader;
  private final DocumentIngestService documentIngestService;
  private final LibraryStorageQuotaService storageQuotaService;
  private final AttachmentProperties attachmentProperties;
  private final SupportedDocumentFormats supportedFormats;

  public AttachmentIndexer(
      BoundedDownloader attachmentDownloader,
      DocumentIngestService documentIngestService,
      LibraryStorageQuotaService storageQuotaService,
      AttachmentProperties attachmentProperties,
      SupportedDocumentFormats supportedFormats) {
    this.attachmentDownloader = attachmentDownloader;
    this.documentIngestService = documentIngestService;
    this.storageQuotaService = storageQuotaService;
    this.attachmentProperties = attachmentProperties;
    this.supportedFormats = supportedFormats;
  }

  /**
   * {@link #indexAll(AttachmentAccess, List, UUID, String, SourceType, AttachmentLimits)} under the
   * shared {@link AttachmentProperties#limits()} - for a connector without attachment numbers of
   * its own.
   */
  public List<String> indexAll(
      AttachmentAccess access,
      List<AttachmentSource> sources,
      UUID parentDocumentId,
      String parentPath,
      SourceType sourceType)
      throws InterruptedException {
    return indexAll(
        access, sources, parentDocumentId, parentPath, sourceType, attachmentProperties.limits());
  }

  /**
   * Indexes every attachment of {@code sources} up to {@link AttachmentLimits#maxPerParent()} and
   * the root document's budget over all nesting levels ({@link AttachmentProperties#maxPerRoot()},
   * {@link AttachmentProperties#maxBytesPerRoot()}).
   *
   * @return the {@code file_path} of every attachment created or confirmed unchanged, never {@code
   *     null}
   */
  public List<String> indexAll(
      AttachmentAccess access,
      List<AttachmentSource> sources,
      UUID parentDocumentId,
      String parentPath,
      SourceType sourceType,
      AttachmentLimits limits)
      throws InterruptedException {
    if (sources.isEmpty()) {
      return List.of();
    }
    boolean topLevel = RECURSION_DEPTH.get() == null;
    int depth = topLevel ? 0 : RECURSION_DEPTH.get();
    if (depth >= attachmentProperties.maxDepth()) {
      log.warn(
          "Maximum attachment depth ({}) reached for {}, skipping {} nested attachment(s)",
          attachmentProperties.maxDepth(),
          names(access).of(parentPath),
          sources.size());
      access.markDeferred();
      countSkipped(access, sources.size());
      return List.of();
    }
    if (topLevel) {
      RECURSION_DEPTH.set(0);
      ROOT_BUDGET.set(new RootBudget());
    }
    try {
      int limit = Math.min(sources.size(), limits.maxPerParent());
      if (sources.size() > limit) {
        log.info(
            "Parent document {} carries {} attachments, processing only the first {} (attachment"
                + " limit)",
            names(access).of(parentPath),
            sources.size(),
            limit);
        access.markDeferred();
        countSkipped(access, sources.size() - limit);
      }
      List<String> indexedPaths = new ArrayList<>();
      RECURSION_DEPTH.set(depth + 1);
      try {
        for (int i = 0; i < limit; i++) {
          AttachmentSource source = sources.get(i);
          if (ROOT_BUDGET.get().documents >= attachmentProperties.maxPerRoot()) {
            log.warn(
                "The attachments below the root of {} reached the limit of {} documents, skipping"
                    + " {} more (opaa.indexing.attachments.max-per-root)",
                names(access).of(parentPath),
                attachmentProperties.maxPerRoot(),
                limit - i);
            access.markDeferred();
            countSkipped(access, limit - i);
            break;
          }
          ROOT_BUDGET.get().documents++;
          if (source instanceof AttachmentSource.Download download) {
            RequestPoliteness.delayBeforeRequest(download.requestDelayMs());
          }
          indexOne(access, source, parentDocumentId, parentPath, sourceType, limits)
              .ifPresent(indexedPaths::add);
        }
      } finally {
        RECURSION_DEPTH.set(depth);
      }
      return List.copyOf(indexedPaths);
    } finally {
      if (topLevel) {
        RECURSION_DEPTH.remove();
        ROOT_BUDGET.remove();
      }
    }
  }

  /** Documents and bytes the attachments below one root document have used so far. */
  private static final class RootBudget {
    private int documents;
    private long bytes;
  }

  /** How log lines name the attachments of the library {@code access} stores into. */
  private static LoggedName names(AttachmentAccess access) {
    return access.targetLibrary().loggedNames();
  }

  private static void countSkipped(AttachmentAccess access, int count) {
    for (int i = 0; i < count; i++) {
      access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
    }
  }

  private Optional<String> indexOne(
      AttachmentAccess access,
      AttachmentSource source,
      UUID parentDocumentId,
      String parentPath,
      SourceType sourceType,
      AttachmentLimits limits)
      throws InterruptedException {
    return switch (source) {
      case AttachmentSource.Download download ->
          indexDownload(access, download, parentDocumentId, parentPath, sourceType, limits);
      case AttachmentSource.LocalFile localFile ->
          indexLocalFile(access, localFile, parentDocumentId, parentPath, sourceType);
    };
  }

  private Optional<String> indexDownload(
      AttachmentAccess access,
      AttachmentSource.Download download,
      UUID parentDocumentId,
      String parentPath,
      SourceType sourceType,
      AttachmentLimits limits)
      throws InterruptedException {
    BoundedDownloader.DownloadedFile downloaded = null;
    try {
      downloaded =
          attachmentDownloader.downloadBounded(
              download.httpClient(),
              download.url(),
              download.suggestedFileName(),
              limits.maxSizeBytes(),
              download.authHeader().get(),
              RedirectFollowingFetcher.RedirectPolicy.REJECT_OFF_ORIGIN,
              access.rateLimitListener(),
              names(access));

      String contentType = downloaded.contentType();
      if (isHtmlContentType(contentType)) {
        // An HTML response on what the caller identified as an attachment link - a bot-protection
        // challenge or a 200-status error page - must never be trusted just because the URL
        // carried a supported extension.
        log.info(
            "Skipping attachment that answered with HTML instead of a document (likely a"
                + " bot-protection or error page): {} (from {})",
            names(access).of(download.url()),
            names(access).of(parentPath));
        access
            .events()
            .record(
                IndexingEventCategory.REJECTED,
                "Anlage antwortete mit HTML statt einem Dokument (vermutlich Bot-Schutz)",
                download.url());
        access.markDeferred();
        access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
        return Optional.empty();
      }

      // The GSB profile's candidates carry no extension in their URL - resolved here, once the
      // response's actual Content-Type is known. Only a display name / hint from here on; the
      // accept/reject decision below is made from the downloaded bytes.
      String fileName = resolveFileName(download.suggestedFileName(), contentType);

      // Caught here, not by the broader catch (IOException | InterruptedException e) below - that
      // one reports "Anlage nicht erreichbar", which would be misleading for a read failure on a
      // file already downloaded; the remote end answered just fine.
      String detectedMimeType;
      try {
        detectedMimeType = SupportedDocumentFormats.detectMediaType(downloaded.path());
      } catch (IOException e) {
        log.warn(
            "Could not read downloaded attachment to detect its format, skipping: {} (from {})",
            names(access).of(download.url()),
            names(access).of(parentPath),
            names(access).of(e));
        access
            .events()
            .record(
                IndexingEventCategory.ERROR,
                "Anlage konnte nach dem Herunterladen nicht auf ihr Format geprüft werden",
                download.url());
        access.markDeferred();
        access.progress().recordAttachment(AttachmentOutcome.FAILED);
        return Optional.empty();
      }
      SupportedDocumentFormats.ContentDecision decision =
          supportedFormats.decideForFileName(fileName, detectedMimeType);
      if (!decision.supported()) {
        log.info(
            "Skipping attachment with an unsupported format: {} (from {}, Content-Type {})",
            names(access).of(download.url()),
            names(access).of(parentPath),
            contentType);
        access
            .events()
            .record(
                IndexingEventCategory.UNSUPPORTED_FORMAT,
                "Anlagenformat wird nicht unterstützt",
                download.url());
        access.markDeferred();
        access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
        return Optional.empty();
      }
      if (decision.extensionMismatch()) {
        // Indexed anyway, only reported.
        access
            .events()
            .record(
                IndexingEventCategory.FORMAT_MISMATCH,
                "Dateiendung passt nicht zum erkannten Inhalt (erkannt: "
                    + decision.detectedExtension()
                    + ")",
                download.url());
      }

      long size = Files.size(downloaded.path());
      return storeAttachment(
          access,
          downloaded.path(),
          fileName,
          download.url(),
          null,
          size,
          parentDocumentId,
          parentPath,
          sourceType);
    } catch (BoundedDownloader.AttachmentTooLargeException e) {
      log.warn(
          "Skipping attachment exceeding the size limit of {} bytes: {} (from {})",
          limits.maxSizeBytes(),
          names(access).of(download.url()),
          names(access).of(parentPath));
      access
          .events()
          .record(
              IndexingEventCategory.REJECTED,
              "Anlage überschreitet die zulässige Größe",
              download.url());
      access.markDeferred();
      access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
    } catch (RedirectFollowingFetcher.RedirectRejectedException e) {
      log.warn(
          "Attachment redirected to a foreign host, skipping: {} (from {}, {})",
          names(access).of(download.url()),
          names(access).of(parentPath),
          names(access).of(e.getMessage()));
      access
          .events()
          .record(IndexingEventCategory.REJECTED, e.userMessage() + " (Anlage)", download.url());
      access.markDeferred();
      access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
    } catch (TargetAddressValidator.TargetAddressBlockedException e) {
      log.warn(
          "Attachment target rejected, skipping: {} (from {}, {})",
          names(access).of(download.url()),
          names(access).of(parentPath),
          names(access).of(e.getMessage()));
      access
          .events()
          .record(IndexingEventCategory.REJECTED, e.getMessage() + " (Anlage)", download.url());
      access.markDeferred();
      access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
    } catch (IOException e) {
      RunEndingFailures.rethrow(e);
      log.warn(
          "Attachment unreachable, skipping: {} (from {}, {})",
          names(access).of(download.url()),
          names(access).of(parentPath),
          names(access).of(e.getMessage()));
      access
          .events()
          .record(
              IndexingEventCategory.UNREACHABLE,
              ProxyRefusal.failureMessage(e, "Anlage nicht erreichbar"),
              download.url());
      access.markDeferred();
      access.progress().recordAttachment(AttachmentOutcome.FAILED);
    } catch (Exception e) {
      RunEndingFailures.rethrow(e);
      log.error(
          "Failed to process attachment: {} (from {})",
          names(access).of(download.url()),
          names(access).of(parentPath),
          names(access).of(e));
      access
          .events()
          .record(
              IndexingEventCategory.ERROR,
              DocumentIngestOutcomes.ATTACHMENT_FAILED_MESSAGE,
              download.url());
      access.markDeferred();
      access.progress().recordAttachment(AttachmentOutcome.FAILED);
    } finally {
      if (downloaded != null) {
        try {
          Files.deleteIfExists(downloaded.path());
        } catch (IOException e) {
          log.warn("Failed to delete temp file: {}", downloaded.path(), names(access).of(e));
        }
      }
    }
    return Optional.empty();
  }

  /**
   * Indexes an attachment whose bytes are already on disk - the case Mail and Confluence need, no
   * download step involved here. {@code localFile.filePathIdentity()} is this attachment's {@code
   * file_path} (ADR-0022, Entscheidung 2); {@code localFile.fileName()} is only its display name.
   */
  private Optional<String> indexLocalFile(
      AttachmentAccess access,
      AttachmentSource.LocalFile localFile,
      UUID parentDocumentId,
      String parentPath,
      SourceType sourceType) {
    try {
      String detectedMimeType = SupportedDocumentFormats.detectMediaType(localFile.file());
      SupportedDocumentFormats.ContentDecision decision =
          supportedFormats.decideForFileName(localFile.fileName(), detectedMimeType);
      if (!decision.supported()) {
        log.info(
            "Skipping local attachment with an unsupported format: {} (from {})",
            names(access).of(localFile.fileName()),
            names(access).of(parentPath));
        access
            .events()
            .record(
                IndexingEventCategory.UNSUPPORTED_FORMAT,
                "Anlagenformat wird nicht unterstützt",
                localFile.fileName());
        access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
        return Optional.empty();
      }
      if (decision.extensionMismatch()) {
        access
            .events()
            .record(
                IndexingEventCategory.FORMAT_MISMATCH,
                "Dateiendung passt nicht zum erkannten Inhalt (erkannt: "
                    + decision.detectedExtension()
                    + ")",
                localFile.fileName());
      }
      long size = Files.size(localFile.file());
      return storeAttachment(
          access,
          localFile.file(),
          localFile.fileName(),
          localFile.filePathIdentity(),
          localFile.remoteVersion(),
          size,
          parentDocumentId,
          parentPath,
          sourceType);
    } catch (IOException e) {
      log.warn(
          "Failed to read local attachment, skipping: {} (from {})",
          names(access).of(localFile.fileName()),
          names(access).of(parentPath),
          names(access).of(e));
      access
          .events()
          .record(
              IndexingEventCategory.ERROR,
              "Anlage konnte nicht gelesen werden",
              localFile.fileName());
      // See storeAttachment's own comment: present in the parent, only not readable this run.
      access.recordIndexedAttachment(localFile.filePathIdentity(), false);
      access.progress().recordAttachment(AttachmentOutcome.FAILED);
      return Optional.empty();
    }
  }

  /**
   * Ingest and outcome handling shared by both branches; {@code remoteVersion} is {@code null} for
   * a download. Whatever the outcome, the attachment is reported as present, so a transient failure
   * cannot make the caller's reconciliation delete an indexed attachment.
   */
  private Optional<String> storeAttachment(
      AttachmentAccess access,
      Path localFile,
      String fileName,
      String filePathIdentity,
      String remoteVersion,
      long size,
      UUID parentDocumentId,
      String parentPath,
      SourceType sourceType) {
    RootBudget root = ROOT_BUDGET.get();
    if (size > attachmentProperties.maxBytesPerRoot() - root.bytes) {
      log.warn(
          "Skipping attachment {} (from {}): the attachments below its root would exceed {} bytes"
              + " (opaa.indexing.attachments.max-bytes-per-root)",
          names(access).of(filePathIdentity),
          names(access).of(parentPath),
          attachmentProperties.maxBytesPerRoot());
      access
          .events()
          .record(
              IndexingEventCategory.REJECTED,
              "Anlagen des Dokuments überschreiten zusammen die zulässige Größe",
              filePathIdentity);
      access.markDeferred();
      access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
      return Optional.empty();
    }
    root.bytes += size;
    try {
      DocumentIngestResult result =
          documentIngestService.ingest(
              DocumentIngest.builder(access.targetLibrary())
                  .file(localFile, size)
                  .filePath(filePathIdentity)
                  .fileName(fileName)
                  .sourceType(sourceType)
                  .parentDocumentId(parentDocumentId)
                  .sourceEntryUrl(parentPath)
                  .context(access.sourceContext())
                  .changeMarker(remoteVersion)
                  .build(),
              access);
      DocumentIngestOutcomes.record(
          access.events(),
          result,
          filePathIdentity,
          DocumentIngestOutcomes.QuotaMessages.of(storageQuotaService, access.targetLibrary()),
          DocumentIngestOutcomes.ATTACHMENT_FAILED_MESSAGE);
      if (result == DocumentIngestResult.QUOTA_EXCEEDED
          || result == DocumentIngestResult.PERSONAL_QUOTA_EXCEEDED) {
        access.progress().recordQuotaReached();
      }
      switch (result) {
        case QUOTA_EXCEEDED, PERSONAL_QUOTA_EXCEEDED, FAILED -> {
          // Retried on a future run: deferred, so a conditional GET cannot suppress it.
          access.markDeferred();
          access.recordIndexedAttachment(filePathIdentity, false);
          access.progress().recordAttachment(AttachmentOutcome.FAILED);
          return Optional.empty();
        }
        case FILE_PATH_TOO_LONG -> {
          // Rejected for good without a row: the path grows with its parent's and its own name.
          access.recordIndexedAttachment(filePathIdentity, false);
          access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
          return Optional.empty();
        }
        case NO_EXTRACTABLE_TEXT, MALWARE_FOUND -> {
          // Rejected and marked FAILED for good: a scan PDF gains no text layer on retry, and an
          // infected file is skipped while unchanged.
          access.recordIndexedAttachment(filePathIdentity, false);
          access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
          return Optional.empty();
        }
        case SKIPPED -> {
          // Unchanged (same checksum as an already-indexed document): confirmed present, not a
          // document again.
          access.recordIndexedAttachment(filePathIdentity, false);
          access.progress().recordAttachment(AttachmentOutcome.SKIPPED);
        }
        case PROCESSED -> {
          access.recordIndexedAttachment(filePathIdentity, true);
          access.progress().recordAttachment(AttachmentOutcome.PROCESSED);
        }
      }
      log.info(
          "Indexed attachment: {} (from {})",
          names(access).of(filePathIdentity),
          names(access).of(parentPath));
      return Optional.of(filePathIdentity);
    } catch (IOException e) {
      log.error(
          "Failed to process attachment: {} (from {})",
          names(access).of(filePathIdentity),
          names(access).of(parentPath),
          names(access).of(e));
      access
          .events()
          .record(
              IndexingEventCategory.ERROR,
              DocumentIngestOutcomes.ATTACHMENT_FAILED_MESSAGE,
              filePathIdentity);
      access.markDeferred();
      access.recordIndexedAttachment(filePathIdentity, false);
      access.progress().recordAttachment(AttachmentOutcome.FAILED);
      return Optional.empty();
    }
  }

  /**
   * Appends an extension derived from {@code contentType} when {@code suggestedFileName} carries
   * none at all - the Government Site Builder case, a no-op for {@link AttachmentProfile#GENERIC}.
   * Checks {@code AttachmentProfile.fileHasSomeExtension}, not {@link
   * SupportedDocumentFormats#isSupported}, so a candidate with an unrecognized extension gets no
   * second one. From here on only the detected content decides acceptance.
   */
  private String resolveFileName(String suggestedFileName, String contentType) {
    if (AttachmentProfile.fileHasSomeExtension(suggestedFileName)) {
      return suggestedFileName;
    }
    String extension = supportedFormats.extensionForContentType(contentType);
    if (extension == null) {
      return suggestedFileName;
    }
    String baseName =
        suggestedFileName == null || suggestedFileName.isBlank() ? "attachment" : suggestedFileName;
    return baseName + extension;
  }

  /** Whether {@code contentType} (the raw {@code Content-Type} header value) denotes HTML. */
  private static boolean isHtmlContentType(String contentType) {
    if (contentType == null) {
      return false;
    }
    String mediaType = contentType.split(";", 2)[0].strip().toLowerCase(Locale.ROOT);
    return mediaType.equals("text/html") || mediaType.equals("application/xhtml+xml");
  }
}
