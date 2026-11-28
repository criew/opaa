package io.opaa.library;

import io.opaa.api.types.OrphanedOriginalSkipReason;
import io.opaa.common.NotFoundException;
import io.opaa.common.ValidationException;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.UploadProperties;
import io.opaa.knowledge.UploadStoreUnavailableException;
import io.opaa.knowledge.UploadedOriginalRef;
import io.opaa.knowledge.UploadedOriginalStore;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Finds and, on explicit request, removes orphaned originals (ADR-0030, "Konsequenzen"), inside one
 * library or over an organization's whole storage area. Reporting changes nothing; deleting removes
 * only the locators handed in after re-checking each. Orphaned is what no row of any status points
 * to; nothing inside the grace period is touched. Locators resolve within the caller's
 * organization.
 */
@Service
public class OrphanedOriginalCleanupService {

  /**
   * Orphans listed per report, storage areas listed per storage-bound report, and locators accepted
   * per delete call.
   */
  public static final int MAX_LISTED = 500;

  private static final Logger log = LoggerFactory.getLogger(OrphanedOriginalCleanupService.class);

  private final KnowledgeLibraryRepository libraryRepository;
  private final DocumentRepository documentRepository;
  private final UploadedOriginalStore store;
  private final UploadProperties uploadProperties;
  private final Clock clock;

  public OrphanedOriginalCleanupService(
      KnowledgeLibraryRepository libraryRepository,
      DocumentRepository documentRepository,
      UploadedOriginalStore store,
      UploadProperties uploadProperties,
      Clock clock) {
    this.libraryRepository = libraryRepository;
    this.documentRepository = documentRepository;
    this.store = store;
    this.uploadProperties = uploadProperties;
    this.clock = clock;
  }

  /**
   * Lists the orphaned originals of {@code libraryId} (foreign: 404), at most {@link #MAX_LISTED}.
   * {@code minimumAgeMinutes} may raise the grace period, never lower it.
   *
   * @throws ValidationException when {@code minimumAgeMinutes} undercuts the grace period
   * @throws UploadStoreUnavailableException when the store cannot be listed right now
   */
  public OrphanedOriginalReport report(
      UUID organizationId, UUID libraryId, Integer minimumAgeMinutes) {
    requireLibrary(organizationId, libraryId);
    int appliedMinutes = applicableMinutes(minimumAgeMinutes);
    Set<String> known = new HashSet<>(documentRepository.findFilePathsByLibraryId(libraryId));
    Scan scan = scan(organizationId, libraryId, known, threshold(appliedMinutes), MAX_LISTED);
    OrphanedOriginalReport report =
        new OrphanedOriginalReport(
            scan.listed(),
            scan.orphanCount(),
            scan.scannedCount(),
            scan.referencedCount(),
            scan.withinGracePeriodCount(),
            appliedMinutes);
    log.info(
        "Orphan report for library {}: {} stored original(s) scanned, {} referenced by a row, {}"
            + " orphaned (older than {} minute(s)), {} within the grace period{}",
        libraryId,
        report.scannedCount(),
        report.referencedCount(),
        report.orphanCount(),
        appliedMinutes,
        report.withinGracePeriodCount(),
        report.isTruncated() ? " - listing truncated at " + MAX_LISTED : "");
    return report;
  }

  /**
   * Lists the organization's non-empty storage areas without a library row, capped at {@link
   * #MAX_LISTED} areas and orphans. The grace period counts from when each original was written.
   *
   * @throws ValidationException when {@code minimumAgeMinutes} undercuts the grace period
   * @throws UploadStoreUnavailableException when the store cannot be listed right now
   */
  public OrphanedLibraryReport reportOrphanedLibraries(
      UUID organizationId, Integer minimumAgeMinutes) {
    int appliedMinutes = applicableMinutes(minimumAgeMinutes);
    Instant threshold = threshold(appliedMinutes);
    Set<UUID> ownLibraries =
        new HashSet<>(libraryRepository.findIdsByOrganizationId(organizationId));
    // a private library's area is never counted: as a part of the private libraries it could be
    // set off against their number in the index status
    Set<UUID> uncounted = libraryRepository.findPrivateIdsByOrganizationId(organizationId);
    List<OrphanedLibrary> listed = new ArrayList<>();
    int[] counts = new int[4]; // scanned areas, known areas, orphaned areas, orphans listed
    store.forEachStoredLibrary(
        organizationId,
        libraryId -> {
          // the chat attachments' area has no library row by design; its own cleanup holds it
          // against chat_attachments
          if (uncounted.contains(libraryId)
              || UploadedOriginalStore.CHAT_ATTACHMENT_AREA.equals(libraryId)) {
            return;
          }
          counts[0]++;
          // Any row anywhere protects the area, not only one of this organization: an area whose
          // library belongs elsewhere is misfiled, and deleting it would cross the boundary this
          // run exists to respect.
          if (ownLibraries.contains(libraryId) || libraryRepository.existsById(libraryId)) {
            counts[1]++;
            return;
          }
          boolean listable = listed.size() < MAX_LISTED;
          Scan scan =
              scan(
                  organizationId,
                  libraryId,
                  Set.of(),
                  threshold,
                  listable ? MAX_LISTED - counts[3] : 0);
          if (scan.scannedCount() == 0) {
            return;
          }
          counts[2]++;
          if (listable) {
            counts[3] += scan.listed().size();
            listed.add(
                new OrphanedLibrary(
                    libraryId,
                    scan.listed(),
                    scan.orphanCount(),
                    scan.scannedCount(),
                    scan.withinGracePeriodCount(),
                    scan.orphanSize()));
          }
        });
    OrphanedLibraryReport report =
        new OrphanedLibraryReport(listed, counts[2], counts[0], counts[1], appliedMinutes);
    log.info(
        "Orphan report for organization {}: {} storage area(s) scanned, {} with a library row, {}"
            + " orphaned and holding at least one original (older than {} minute(s)){}",
        organizationId,
        report.scannedLibraryCount(),
        report.knownLibraryCount(),
        report.libraryCount(),
        appliedMinutes,
        report.isTruncated() ? " - listing truncated at " + MAX_LISTED : "");
    return report;
  }

  /**
   * Removes only the originals behind {@code locators} that one fresh reading shows unreferenced,
   * past the grace period and held for this library; a failed removal marks the rest {@code
   * DELETE_FAILED}, and the result still names every original that went.
   *
   * @throws ValidationException when no or more than {@link #MAX_LISTED} locators are given
   * @throws UploadStoreUnavailableException when the store is unreadable before any removal
   */
  public OrphanedOriginalDeletion delete(
      UUID organizationId, UUID libraryId, List<String> locators) {
    requireLibrary(organizationId, libraryId);
    Set<String> requested = requested(locators);
    Set<String> known = new HashSet<>(documentRepository.findFilePathsByLibraryId(libraryId));
    return remove(organizationId, libraryId, requested, known);
  }

  /**
   * {@link #delete} for a library that no longer exists anywhere; an existing one is rejected the
   * same way whatever its organization.
   *
   * @throws ValidationException when the library exists, or for no or too many locators
   * @throws UploadStoreUnavailableException when the store is unreadable before any removal
   */
  public OrphanedOriginalDeletion deleteInOrphanedLibrary(
      UUID organizationId, UUID libraryId, List<String> locators) {
    if (UploadedOriginalStore.CHAT_ATTACHMENT_AREA.equals(libraryId)) {
      return new OrphanedOriginalDeletion(
          List.of(),
          requested(locators).stream()
              .map(locator -> skip(locator, OrphanedOriginalSkipReason.NOT_IN_STORE))
              .toList());
    }
    if (libraryRepository.existsById(libraryId)) {
      if (libraryRepository.findById(libraryId).filter(KnowledgeLibrary::isOwnerOnly).isPresent()) {
        // a private library is unknown to the administration: answered as an empty area, untouched
        return new OrphanedOriginalDeletion(
            List.of(),
            requested(locators).stream()
                .map(locator -> skip(locator, OrphanedOriginalSkipReason.NOT_IN_STORE))
                .toList());
      }
      throw new ValidationException(
          "Diese Bibliothek lässt sich über diesen Weg nicht aufräumen - für eine vorhandene"
              + " Bibliothek ist der bibliotheksbezogene Aufräumlauf zuständig");
    }
    // No row can name a locator of a library that does not exist: documents.library_id is a
    // foreign key, so the set of protecting rows is empty rather than merely unread.
    return remove(organizationId, libraryId, requested(locators), Set.of());
  }

  /**
   * The locators to work on, blanks and duplicates removed.
   *
   * @throws ValidationException when none or more than {@link #MAX_LISTED} remain
   */
  private static Set<String> requested(List<String> locators) {
    Set<String> requested = new LinkedHashSet<>();
    for (String locator : locators) {
      if (locator != null && !locator.isBlank()) {
        requested.add(locator);
      }
    }
    if (requested.isEmpty()) {
      throw new ValidationException("locators darf nicht leer sein");
    }
    if (requested.size() > MAX_LISTED) {
      throw new ValidationException(
          "locators darf höchstens " + MAX_LISTED + " Einträge enthalten, war " + requested.size());
    }
    return requested;
  }

  /**
   * The one removal path of both runs. {@code known} is what a row protects; the grace period is
   * always the configured one, never a raised one from a report - the report may look further back
   * than it deletes, not the other way round.
   */
  private OrphanedOriginalDeletion remove(
      UUID organizationId, UUID libraryId, Set<String> requested, Set<String> known) {
    Instant threshold = threshold(uploadProperties.orphanGraceMinutes());
    Map<String, UploadedOriginalStore.StoredOriginal> inStore = new HashMap<>();
    store.forEachStoredOriginal(
        organizationId,
        libraryId,
        original -> {
          if (requested.contains(original.locator())) {
            inStore.put(original.locator(), original);
          }
        });
    List<String> deleted = new ArrayList<>();
    List<OrphanedOriginalDeletion.Skipped> skipped = new ArrayList<>();
    for (String locator : requested) {
      UploadedOriginalStore.StoredOriginal original = inStore.get(locator);
      // Referenced first, whether or not the store still holds it: that a row points to this
      // locator is the one fact the caller has to see - a stale report, or the wrong list pasted.
      if (known.contains(locator)) {
        skipped.add(skip(locator, OrphanedOriginalSkipReason.REFERENCED));
      } else if (original == null) {
        skipped.add(skip(locator, OrphanedOriginalSkipReason.NOT_IN_STORE));
      } else if (original.lastModified().isAfter(threshold)) {
        skipped.add(skip(locator, OrphanedOriginalSkipReason.WITHIN_GRACE_PERIOD));
      } else if (removed(organizationId, libraryId, locator)) {
        deleted.add(locator);
      } else {
        skipped.add(skip(locator, OrphanedOriginalSkipReason.DELETE_FAILED));
      }
    }
    log.info(
        "Orphan cleanup for library {}: {} original(s) removed, {} skipped",
        libraryId,
        deleted.size(),
        skipped.size());
    return new OrphanedOriginalDeletion(deleted, skipped);
  }

  /**
   * One walk over the storage area of {@code libraryId}, counting everything it sees and listing at
   * most {@code listBudget} orphans - the shared body of both reports. {@code known} names the
   * locators a row protects; for a library that no longer exists it is empty, and then every stored
   * original past the grace period is an orphan.
   */
  private Scan scan(
      UUID organizationId, UUID libraryId, Set<String> known, Instant threshold, int listBudget) {
    List<OrphanedOriginal> listed = new ArrayList<>();
    int[] counts = new int[4]; // scanned, orphans, within grace period, referenced
    long[] orphanSize = new long[1];
    store.forEachStoredOriginal(
        organizationId,
        libraryId,
        original -> {
          counts[0]++;
          if (known.contains(original.locator())) {
            counts[3]++;
            return;
          }
          if (original.lastModified().isAfter(threshold)) {
            counts[2]++;
            return;
          }
          counts[1]++;
          orphanSize[0] += original.size();
          if (listed.size() < listBudget) {
            listed.add(
                new OrphanedOriginal(original.locator(), original.lastModified(), original.size()));
          }
        });
    return new Scan(listed, counts[1], counts[0], counts[3], counts[2], orphanSize[0]);
  }

  /** What one walk over a storage area saw. */
  private record Scan(
      List<OrphanedOriginal> listed,
      int orphanCount,
      int scannedCount,
      int referencedCount,
      int withinGracePeriodCount,
      long orphanSize) {}

  /**
   * The age threshold a report applies: the configured grace period, raised by {@code
   * minimumAgeMinutes} if it names a larger one.
   *
   * @throws ValidationException when it names a smaller one
   */
  private int applicableMinutes(Integer minimumAgeMinutes) {
    int graceMinutes = uploadProperties.orphanGraceMinutes();
    if (minimumAgeMinutes != null && minimumAgeMinutes < graceMinutes) {
      throw new ValidationException(
          "minimumAgeMinutes darf die konfigurierte Schonfrist von "
              + graceMinutes
              + " Minuten nicht unterschreiten, war "
              + minimumAgeMinutes);
    }
    return minimumAgeMinutes == null ? graceMinutes : minimumAgeMinutes;
  }

  private Instant threshold(int minutes) {
    return clock.instant().minus(Duration.ofMinutes(minutes));
  }

  /**
   * Whether the original behind {@code locator} is confirmed gone: {@link
   * UploadedOriginalStore#delete} swallows a refused removal, so only the check afterwards settles
   * it. An unreachable store answers that check with an exception - caught here, because one
   * locator's failure must not cost the caller the record of the ones already removed.
   */
  private boolean removed(UUID organizationId, UUID libraryId, String locator) {
    UploadedOriginalRef ref = new UploadedOriginalRef(organizationId, libraryId, locator);
    try {
      store.delete(ref);
      return !store.belongsToLibrary(ref);
    } catch (UploadStoreUnavailableException e) {
      log.warn(
          "Upload store did not confirm the removal of {} in library {}; reported as failed",
          locator,
          libraryId);
      return false;
    }
  }

  private static OrphanedOriginalDeletion.Skipped skip(
      String locator, OrphanedOriginalSkipReason reason) {
    return new OrphanedOriginalDeletion.Skipped(locator, reason);
  }

  /** A private library is its owner's alone and as absent here as one of another organization. */
  private void requireLibrary(UUID organizationId, UUID libraryId) {
    if (libraryRepository.requireInOrganization(libraryId, organizationId).isOwnerOnly()) {
      throw new NotFoundException("Bibliothek nicht gefunden");
    }
  }
}
