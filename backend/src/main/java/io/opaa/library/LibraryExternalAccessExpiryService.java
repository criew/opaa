package io.opaa.library;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.api.types.ExternalAccessState;
import io.opaa.asset.AssetVisibilityHistoryCause;
import io.opaa.asset.AssetVisibilityHistoryService;
import io.opaa.audit.AuditEvent;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import java.time.Instant;
import java.time.InstantSource;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Records that an expired Fremdzugangsfreigabe stopped taking effect (ADR-0035); {@link
 * KnowledgeLibrary#isExternalAccessActive(Instant)} already answers {@code false} once it passes.
 * Writes history ({@link AssetVisibilityHistoryCause#EXTERNAL_ACCESS_EXPIRED}, no actor) and a
 * system-process audit entry. Idempotent; selects under a row lock, so concurrent runs write once.
 */
@Service
public class LibraryExternalAccessExpiryService {

  static final String EXTERNAL_ACCESS_ACTOR = "external-access-expiry";

  private static final Logger log =
      LoggerFactory.getLogger(LibraryExternalAccessExpiryService.class);

  private final KnowledgeLibraryRepository libraryRepository;
  private final AssetVisibilityHistoryService visibilityHistoryService;
  private final AuditEventRecorder auditEventRecorder;
  private final InstantSource clock;

  public LibraryExternalAccessExpiryService(
      KnowledgeLibraryRepository libraryRepository,
      AssetVisibilityHistoryService visibilityHistoryService,
      AuditEventRecorder auditEventRecorder,
      InstantSource clock) {
    this.libraryRepository = libraryRepository;
    this.visibilityHistoryService = visibilityHistoryService;
    this.auditEventRecorder = auditEventRecorder;
    this.clock = clock;
  }

  /**
   * @return how many releases this run took out of effect
   */
  @Transactional
  public int runOnce() {
    Instant now = clock.instant();
    List<KnowledgeLibrary> due =
        libraryRepository.findAllById(libraryRepository.lockExpiredExternalAccess(now));
    for (KnowledgeLibrary library : due) {
      Instant ranTo = library.getExternalAccessExpiresAt();
      library.expireExternalAccess();
      KnowledgeLibrary saved = libraryRepository.save(library);
      visibilityHistoryService.recordExternalAccessChanged(
          saved,
          saved.getExternalAccessState(),
          saved.getExternalAccessExpiresAt(),
          AssetVisibilityHistoryCause.EXTERNAL_ACCESS_EXPIRED,
          null);
      auditEventRecorder.recordSystemProcessAction(
          AuditEvent.builder()
              .organizationId(saved.getOrganizationId())
              .actorRef(EXTERNAL_ACCESS_ACTOR)
              .type(AuditEventType.ASSET_EXTERNAL_ACCESS_EXPIRED)
              .object(AuditObjectType.KNOWLEDGE_LIBRARY, saved.getId(), saved.auditName())
              .before(
                  saved.auditPayload(Map.of("externalAccess", ExternalAccessState.ACTIVE.name())))
              .after(
                  Map.of(
                      "externalAccess",
                      ExternalAccessState.EXPIRED.name(),
                      "cause",
                      "RELEASE_PERIOD_ELAPSED",
                      "expiresAt",
                      ranTo.toString()))
              .outcome(AuditOutcome.SUCCESS)
              .build());
    }
    if (!due.isEmpty()) {
      log.info("External access release expired for {} libraries", due.size());
    }
    return due.size();
  }
}
