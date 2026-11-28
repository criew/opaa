package io.opaa.audit;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.common.AccessDeniedException;
import io.opaa.common.ValidationException;
import io.opaa.organization.Organization;
import java.time.Instant;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

/**
 * The single funnel for audit-log reads (ADR-0068). Every method runs through {@link #loggedAccess}
 * and {@link AuditAccessGate} and writes exactly one self-log entry in its own transaction,
 * whatever the outcome; hence no {@code @PreAuthorize} on the controller. Time range, page size and
 * index are bounded (rejected, not clamped); {@code callerId} never filters.
 */
@Service
public class AuditQueryService {

  /**
   * @see AuditAccessGate#MAX_PAGE_SIZE
   */
  static final int MAX_PAGE_SIZE = AuditAccessGate.MAX_PAGE_SIZE;

  /**
   * @see AuditAccessGate#MAX_PAGE_INDEX
   */
  static final int MAX_PAGE_INDEX = AuditAccessGate.MAX_PAGE_INDEX;

  /**
   * @see AuditAccessGate#MAX_TIME_RANGE_DAYS
   */
  static final long MAX_TIME_RANGE_DAYS = AuditAccessGate.MAX_TIME_RANGE_DAYS;

  /**
   * Matches {@code audit_log.reason varchar(1000)} - the single source of this bound; {@code
   * DiagnosticContextLogQueryService} references this constant rather than copying the number a
   * third time.
   */
  public static final int MAX_REASON_LENGTH = AuditAccessGate.MAX_REASON_LENGTH;

  private static final Sort RECORDED_AT_ASC = Sort.by(Sort.Direction.ASC, "recordedAt");

  private final AuditLogRepository auditLogRepository;
  private final AuditIncidentScopeService incidentScopeService;
  private final AuditActorPseudonymService pseudonymService;
  private final AuditEventRecorder eventRecorder;
  private final AuditAccessGate gate;
  private final AuditChainService chainService;

  public AuditQueryService(
      AuditLogRepository auditLogRepository,
      AuditIncidentScopeService incidentScopeService,
      AuditActorPseudonymService pseudonymService,
      AuditEventRecorder eventRecorder,
      AuditAccessGate gate,
      AuditChainService chainService) {
    this.auditLogRepository = auditLogRepository;
    this.incidentScopeService = incidentScopeService;
    this.pseudonymService = pseudonymService;
    this.eventRecorder = eventRecorder;
    this.gate = gate;
    this.chainService = chainService;
  }

  /**
   * Access path "nach Objekt". Rejects {@link AuditObjectType#USER_ACCOUNT}: its {@code object_id}
   * is the person's pseudonym, so querying by it would reconstruct the excluded per-person view;
   * that need is served by {@link #byIncidentScope} or the Rechtehistorie.
   */
  public Page<AuditLogEntry> byObject(
      UUID organizationId,
      UUID callerId,
      String reason,
      AuditObjectType objectType,
      String objectId,
      Instant from,
      Instant to,
      int page,
      int size) {
    Map<String, Object> scope = new LinkedHashMap<>();
    scope.put("accessPath", "by-object");
    scope.put("objectType", str(objectType));
    scope.put("objectId", objectId);
    scope.put("from", str(from));
    scope.put("to", str(to));
    return loggedAccess(
        organizationId,
        callerId,
        reason,
        scope,
        () -> {
          validateTimeRange(from, to);
          if (objectType == AuditObjectType.USER_ACCOUNT) {
            throw new ValidationException(
                "objectType USER_ACCOUNT ist über diesen Weg nicht abfragbar - object_id wäre"
                    + " hier dieselbe Pseudonymkennung, die anderswo actor_ref ist; die"
                    + " anlassbezogene Klärung oder die Rechtehistorie sind der zulässige Weg für"
                    + " diese Frage");
          }
          return auditLogRepository
              .findByOrganizationIdAndObjectTypeAndObjectIdAndRecordedAtBetween(
                  organizationId, objectType, objectId, from, to, pageable(page, size));
        });
  }

  /** Access path "nach Zeitraum". */
  public Page<AuditLogEntry> byTimeRange(
      UUID organizationId,
      UUID callerId,
      String reason,
      Instant from,
      Instant to,
      int page,
      int size) {
    Map<String, Object> scope = new LinkedHashMap<>();
    scope.put("accessPath", "by-time-range");
    scope.put("from", str(from));
    scope.put("to", str(to));
    return loggedAccess(
        organizationId,
        callerId,
        reason,
        scope,
        () -> {
          validateTimeRange(from, to);
          return auditLogRepository.findByOrganizationIdAndRecordedAtBetween(
              organizationId, from, to, pageable(page, size));
        });
  }

  /** Access path "nach Ereignisart". */
  public Page<AuditLogEntry> byEventType(
      UUID organizationId,
      UUID callerId,
      String reason,
      AuditEventType eventType,
      Instant from,
      Instant to,
      int page,
      int size) {
    Map<String, Object> scope = new LinkedHashMap<>();
    scope.put("accessPath", "by-event-type");
    scope.put("eventType", str(eventType));
    scope.put("from", str(from));
    scope.put("to", str(to));
    return loggedAccess(
        organizationId,
        callerId,
        reason,
        scope,
        () -> {
          validateTimeRange(from, to);
          return auditLogRepository.findByOrganizationIdAndEventTypeAndRecordedAtBetween(
              organizationId, eventType, from, to, pageable(page, size));
        });
  }

  /** Access path "nach Vorgang" (correlation_ref). */
  public Page<AuditLogEntry> byCorrelation(
      UUID organizationId,
      UUID callerId,
      String reason,
      String correlationRef,
      Instant from,
      Instant to,
      int page,
      int size) {
    Map<String, Object> scope = new LinkedHashMap<>();
    scope.put("accessPath", "by-correlation");
    scope.put("correlationRef", correlationRef);
    scope.put("from", str(from));
    scope.put("to", str(to));
    return loggedAccess(
        organizationId,
        callerId,
        reason,
        scope,
        () -> {
          validateTimeRange(from, to);
          return auditLogRepository.findByOrganizationIdAndCorrelationRefAndRecordedAtBetween(
              organizationId, correlationRef, from, to, pageable(page, size));
        });
  }

  /**
   * Every event whose actor is the approved grant's named person, within a requested time range
   * that must lie inside the grant's scope (rejected otherwise, see {@link
   * AuditIncidentScopeGrant#covers}). Looks the pseudonym up and never mints one; without one (also
   * after account deletion) the page is empty.
   */
  public Page<AuditLogEntry> byIncidentScope(
      UUID organizationId,
      UUID callerId,
      String reason,
      UUID scopeId,
      Instant from,
      Instant to,
      int page,
      int size) {
    Map<String, Object> scope = new LinkedHashMap<>();
    scope.put("accessPath", "by-incident-scope");
    scope.put("scopeId", str(scopeId));
    scope.put("from", str(from));
    scope.put("to", str(to));
    return loggedAccess(
        organizationId,
        callerId,
        reason,
        scope,
        () -> {
          validateTimeRange(from, to);
          AuditIncidentScopeGrant grant =
              incidentScopeService.findApproved(organizationId, scopeId);
          if (!grant.covers(from, to)) {
            throw new ValidationException(
                "Der angefragte Zeitraum liegt außerhalb der freigegebenen Klärung");
          }
          Pageable pageable = pageable(page, size);
          if (grant.getSubjectUserId() == null) {
            return Page.empty(pageable);
          }
          return pseudonymService
              .findExistingPseudonym(grant.getSubjectUserId())
              .map(
                  pseudonym ->
                      auditLogRepository.findByOrganizationIdAndActorRefAndRecordedAtBetween(
                          organizationId, pseudonym.toString(), from, to, pageable))
              .orElseGet(() -> Page.empty(pageable));
        });
  }

  /**
   * Access path "Kettenprüfung" (ADR-0059, Entscheidung 5): recomputes one month's checksum chain
   * and returns only the result, logged like every access. Only an auditor of the default
   * organization may ask; {@code month} is text so a malformed value is rejected and logged here.
   */
  public AuditChainReport verifyChain(
      UUID organizationId, UUID callerId, String reason, String month) {
    Map<String, Object> scope = new LinkedHashMap<>();
    scope.put("accessPath", "chain-verification");
    scope.put("month", month);
    return loggedAccess(
        organizationId,
        callerId,
        reason,
        scope,
        () -> {
          if (!Organization.DEFAULT_ID.equals(organizationId)) {
            throw new AccessDeniedException(
                "Die Kettenprüfung steht nur der Revision der Standardorganisation offen");
          }
          YearMonth parsed;
          try {
            parsed = YearMonth.parse(month);
          } catch (DateTimeParseException | NullPointerException e) {
            throw new ValidationException("Der Monat muss die Form JJJJ-MM haben");
          }
          return chainService.verify(parsed);
        });
  }

  /**
   * The funnel's own entry: {@link AuditAccessGate} enforces role, Anlass and bounds, and this
   * method says what the resulting entry is - one {@code AUDIT_LOG_ACCESSED} row per call against
   * {@code audit_log} itself, whatever the outcome.
   */
  private <T> T loggedAccess(
      UUID organizationId,
      UUID callerId,
      String reason,
      Map<String, Object> scope,
      Supplier<T> query) {
    return gate.loggedAccess(
        organizationId,
        callerId,
        reason,
        (outcome, cappedReason) ->
            eventRecorder.recordAuditLogAccess(
                organizationId, callerId, scope, outcome, cappedReason),
        query);
  }

  private void validateTimeRange(Instant from, Instant to) {
    gate.validateTimeRange(from, to);
  }

  private Pageable pageable(int page, int size) {
    return gate.pageable(page, size, RECORDED_AT_ASC);
  }

  /**
   * Null-safe {@code toString()} for the {@code scope} maps above - {@link AuditEventRecorder}'s
   * {@code JsonMapper} carries no JSR-310 module, so an {@link Instant} (or any other non-plain
   * value) must already be a plain {@link String} by the time it reaches {@code toJson}.
   */
  private static String str(Object value) {
    return value == null ? null : value.toString();
  }
}
