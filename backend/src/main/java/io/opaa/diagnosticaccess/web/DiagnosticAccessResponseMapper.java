package io.opaa.diagnosticaccess.web;

import io.opaa.api.dto.DiagnosticContextEventDetailResponse;
import io.opaa.api.dto.DiagnosticContextEventPage;
import io.opaa.api.dto.DiagnosticContextEventResponse;
import io.opaa.api.dto.DiagnosticContextRetentionResponse;
import io.opaa.api.dto.DiagnosticImpersonationGrantListResponse;
import io.opaa.api.dto.DiagnosticImpersonationGrantResponse;
import io.opaa.api.dto.LibraryDiagnosticsLockResponse;
import io.opaa.api.dto.OwnDiagnosticContextEventPage;
import io.opaa.api.dto.OwnDiagnosticContextEventResponse;
import io.opaa.api.types.DiagnosticTargetKind;
import io.opaa.diagnosticaccess.DiagnosticContextLogEntry;
import io.opaa.diagnosticaccess.DiagnosticContextRetentionSettings;
import io.opaa.diagnosticaccess.DiagnosticImpersonationGrant;
import io.opaa.diagnosticaccess.OwnDiagnosticContextEvent;
import io.opaa.knowledge.KnowledgeLibrary;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Page;

/**
 * Entity/domain-record to response mapping for the "Sicht als" befugnis- and protocol model. The
 * two page mappings carry {@code events/page/size/hasMore} and nothing else - no total per target
 * person and no aggregate of any kind, which is Leitplanke (g) expressed in the response shape.
 */
final class DiagnosticAccessResponseMapper {

  private DiagnosticAccessResponseMapper() {}

  static DiagnosticImpersonationGrantResponse toResponse(
      DiagnosticImpersonationGrant grant, Instant now) {
    return new DiagnosticImpersonationGrantResponse(
            grant.getId(),
            grant.getHolderUserId(),
            grant.getScopeGroupId(),
            grant.getValidFrom(),
            grant.getValidUntil(),
            grant.getGrantedByUserId(),
            grant.getGrantedAt(),
            grant.isActiveAt(now))
        .revokedAt(grant.getRevokedAt());
  }

  static DiagnosticImpersonationGrantListResponse toListResponse(
      List<DiagnosticImpersonationGrant> grants, Instant now) {
    return new DiagnosticImpersonationGrantListResponse(
        grants.stream().map(grant -> toResponse(grant, now)).toList());
  }

  static DiagnosticContextRetentionResponse toResponse(
      DiagnosticContextRetentionSettings settings) {
    return new DiagnosticContextRetentionResponse(
            settings.getRetentionMonths(), settings.getUpdatedAt())
        .lastCutoff(settings.getLastCutoff());
  }

  static LibraryDiagnosticsLockResponse toResponse(KnowledgeLibrary library) {
    return new LibraryDiagnosticsLockResponse(library.getId(), library.isDiagnosticsLocked());
  }

  static OwnDiagnosticContextEventPage toOwnPage(Page<OwnDiagnosticContextEvent> page) {
    return new OwnDiagnosticContextEventPage(
        page.getContent().stream().map(DiagnosticAccessResponseMapper::toResponse).toList(),
        page.getNumber(),
        page.getSize(),
        page.hasNext());
  }

  static OwnDiagnosticContextEventResponse toResponse(OwnDiagnosticContextEvent event) {
    return new OwnDiagnosticContextEventResponse(event.recordedAt())
        .actorDisplayName(event.actorDisplayName())
        .justification(event.justification());
  }

  static DiagnosticContextEventPage toPage(Page<DiagnosticContextLogEntry> page) {
    return new DiagnosticContextEventPage(
        page.getContent().stream().map(DiagnosticAccessResponseMapper::toResponse).toList(),
        page.getNumber(),
        page.getSize(),
        page.hasNext());
  }

  /**
   * Withholds the two stable per-person keys that would allow grouping by person (Leitplanke (g)):
   * {@code targetRef} of a {@code USER} entry and {@code permissionSnapshot} (only shown per entry
   * by {@link #toDetailResponse}). Rows remain correlatable through {@code recordedAt}, {@code
   * actorRef} and {@code hitRefs}, the latter in one step under a standardised test question.
   */
  static DiagnosticContextEventResponse toResponse(DiagnosticContextLogEntry entry) {
    return new DiagnosticContextEventResponse(
            entry.getEventId(),
            entry.getRecordedAt(),
            entry.getActorRef(),
            entry.getTargetKind(),
            entry.getTestQuestion(),
            entry.getHitCount(),
            entry.getHitRefs())
        .targetRef(
            entry.getTargetKind() == DiagnosticTargetKind.PERMISSION_PROFILE
                ? entry.getTargetRef()
                : null)
        .justification(entry.getJustification());
  }

  /**
   * The single-entry view, which additionally carries {@code permissionSnapshot}. What that costs,
   * stated plainly: an AUDITOR holding a page of event ids can fetch them one by one and group the
   * result by snapshot - the barrier here is not that the evaluation is inexpressible (as it is for
   * the list), it is that every single fetch carries its own Anlass and its own audit_log entry.
   * {@code targetRef} follows the same rule as the list above.
   */
  static DiagnosticContextEventDetailResponse toDetailResponse(DiagnosticContextLogEntry entry) {
    return new DiagnosticContextEventDetailResponse(
            entry.getEventId(),
            entry.getRecordedAt(),
            entry.getActorRef(),
            entry.getTargetKind(),
            entry.getTestQuestion(),
            entry.getHitCount(),
            entry.getHitRefs(),
            entry.getPermissionSnapshot())
        .targetRef(
            entry.getTargetKind() == DiagnosticTargetKind.PERMISSION_PROFILE
                ? entry.getTargetRef()
                : null)
        .justification(entry.getJustification());
  }
}
