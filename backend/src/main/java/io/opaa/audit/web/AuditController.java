package io.opaa.audit.web;

import io.opaa.api.dto.AuditChainVerification;
import io.opaa.api.dto.AuditEventPage;
import io.opaa.api.dto.AuditEventResponse;
import io.opaa.api.dto.AuditIncidentScopeRequest;
import io.opaa.api.dto.AuditIncidentScopeResponse;
import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.audit.AuditIncidentScopeGrant;
import io.opaa.audit.AuditIncidentScopeService;
import io.opaa.audit.AuditLogEntry;
import io.opaa.audit.AuditQueryService;
import io.opaa.audit.AuditResponseRedaction;
import io.opaa.auth.Caller;
import io.opaa.auth.CurrentUser;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The revision access path (AUDITOR role only), funnelled through {@link AuditQueryService}; no
 * generic search, no {@code actor}/{@code sort} parameter. No {@code @PreAuthorize} and {@code
 * reason} bound {@code required = false}, so a rejection reaches the funnel and is logged. Other
 * parameters are bound as real types: a missing or unparsable one yields a Spring MVC 400 without
 * an {@code audit_log} entry.
 */
@RestController
@RequestMapping("/api/v1/audit")
public class AuditController {

  private final AuditQueryService queryService;
  private final AuditIncidentScopeService incidentScopeService;

  public AuditController(
      AuditQueryService queryService, AuditIncidentScopeService incidentScopeService) {
    this.queryService = queryService;
    this.incidentScopeService = incidentScopeService;
  }

  // Deliberately no @PreAuthorize on any of the five read endpoints below - the AUDITOR role check
  // (and the mandatory reason check) happens inside AuditQueryService itself now, so a denial can
  // be logged there; see that class's Javadoc for why an annotation-only check would make a
  // role-based 403 invisible to the one class the specification requires to log it.
  @GetMapping("/events/by-object")
  public AuditEventPage listAuditEventsByObject(
      @RequestParam("objectType") AuditObjectType objectType,
      @RequestParam("objectId") String objectId,
      @RequestParam("from") Instant from,
      @RequestParam("to") Instant to,
      @RequestParam(name = "page", defaultValue = "0") int page,
      @RequestParam(name = "size", defaultValue = "50") int size,
      // required=false (rather than the OpenAPI spec's own "required: true") so a missing reason
      // reaches AuditQueryService, which is where the mandatory-reason rejection is itself logged
      // rather than short-circuited by Spring MVC's own binding error.
      @RequestParam(name = "reason", required = false) String reason,
      @Caller CurrentUser caller) {
    Page<AuditLogEntry> result =
        queryService.byObject(
            caller.organizationId(),
            caller.id(),
            reason,
            objectType,
            objectId,
            from,
            to,
            page,
            size);
    return toPage(result);
  }

  @GetMapping("/events/by-time-range")
  public AuditEventPage listAuditEventsByTimeRange(
      @RequestParam("from") Instant from,
      @RequestParam("to") Instant to,
      @RequestParam(name = "page", defaultValue = "0") int page,
      @RequestParam(name = "size", defaultValue = "50") int size,
      @RequestParam(name = "reason", required = false) String reason,
      @Caller CurrentUser caller) {
    Page<AuditLogEntry> result =
        queryService.byTimeRange(
            caller.organizationId(), caller.id(), reason, from, to, page, size);
    return toPage(result);
  }

  @GetMapping("/events/by-event-type")
  public AuditEventPage listAuditEventsByEventType(
      @RequestParam("eventType") AuditEventType eventType,
      @RequestParam("from") Instant from,
      @RequestParam("to") Instant to,
      @RequestParam(name = "page", defaultValue = "0") int page,
      @RequestParam(name = "size", defaultValue = "50") int size,
      @RequestParam(name = "reason", required = false) String reason,
      @Caller CurrentUser caller) {
    Page<AuditLogEntry> result =
        queryService.byEventType(
            caller.organizationId(), caller.id(), reason, eventType, from, to, page, size);
    return toPage(result);
  }

  @GetMapping("/events/by-correlation")
  public AuditEventPage listAuditEventsByCorrelation(
      @RequestParam("correlationRef") String correlationRef,
      @RequestParam("from") Instant from,
      @RequestParam("to") Instant to,
      @RequestParam(name = "page", defaultValue = "0") int page,
      @RequestParam(name = "size", defaultValue = "50") int size,
      @RequestParam(name = "reason", required = false) String reason,
      @Caller CurrentUser caller) {
    Page<AuditLogEntry> result =
        queryService.byCorrelation(
            caller.organizationId(), caller.id(), reason, correlationRef, from, to, page, size);
    return toPage(result);
  }

  @PreAuthorize("hasRole('AUDITOR')")
  @PostMapping("/incident-scopes")
  public ResponseEntity<AuditIncidentScopeResponse> requestAuditIncidentScope(
      @Valid @RequestBody AuditIncidentScopeRequest request, @Caller CurrentUser caller) {
    AuditIncidentScopeGrant grant =
        incidentScopeService.request(
            caller.organizationId(),
            caller.id(),
            request.getSubjectUserId(),
            request.getScopeStart(),
            request.getScopeEnd(),
            request.getPurpose(),
            request.getReason());
    return ResponseEntity.status(HttpStatus.CREATED).body(toIncidentScopeResponse(grant));
  }

  @PreAuthorize("hasRole('AUDITOR')")
  @PostMapping("/incident-scopes/{scopeId}/approve")
  public AuditIncidentScopeResponse approveAuditIncidentScope(
      @PathVariable UUID scopeId, @Caller CurrentUser caller) {
    AuditIncidentScopeGrant grant =
        incidentScopeService.approve(caller.organizationId(), scopeId, caller.id());
    return toIncidentScopeResponse(grant);
  }

  @GetMapping("/incident-scopes/{scopeId}/events")
  public AuditEventPage listAuditEventsByIncidentScope(
      @PathVariable UUID scopeId,
      @RequestParam("from") Instant from,
      @RequestParam("to") Instant to,
      @RequestParam(name = "page", defaultValue = "0") int page,
      @RequestParam(name = "size", defaultValue = "50") int size,
      @RequestParam(name = "reason", required = false) String reason,
      @Caller CurrentUser caller) {
    Page<AuditLogEntry> result =
        queryService.byIncidentScope(
            caller.organizationId(), caller.id(), reason, scopeId, from, to, page, size);
    return toPage(result);
  }

  /**
   * The verification of the checksum chain of one month (ADR-0059, Entscheidung 5). {@code month}
   * is bound as text so that a malformed value reaches {@link AuditQueryService} and its rejection
   * is logged, like a missing {@code reason}.
   */
  @GetMapping("/chain/{month}")
  public AuditChainVerification verifyAuditChain(
      @PathVariable("month") String month,
      @RequestParam(name = "reason", required = false) String reason,
      @Caller CurrentUser caller) {
    return AuditChainResponseMapper.toResponse(
        queryService.verifyChain(caller.organizationId(), caller.id(), reason, month));
  }

  /** Every entry without its references to persons, see {@link AuditResponseRedaction}. */
  private AuditEventPage toPage(Page<AuditLogEntry> page) {
    return new AuditEventPage(
        page.getContent().stream().map(this::toEventResponse).toList(),
        page.getNumber(),
        page.getSize(),
        page.hasNext());
  }

  private AuditEventResponse toEventResponse(AuditLogEntry entry) {
    return new AuditEventResponse(
            entry.getEventId(),
            entry.getRecordedAt(),
            entry.getOrganizationId(),
            entry.getActorKind(),
            entry.getEventType(),
            entry.getObjectType(),
            entry.getOutcome())
        .actorRef(AuditResponseRedaction.actorRef(entry))
        .objectId(AuditResponseRedaction.objectId(entry))
        .objectLabel(entry.getObjectLabel())
        .subjectKind(entry.getSubjectKind())
        .subjectRef(AuditResponseRedaction.subjectRef(entry))
        .before(AuditResponseRedaction.before(entry))
        .after(AuditResponseRedaction.after(entry))
        .reason(entry.getReason())
        .correlationRef(entry.getCorrelationRef())
        .schemaVersion(
            entry.getSchemaVersion() == null ? null : entry.getSchemaVersion().intValue());
  }

  private AuditIncidentScopeResponse toIncidentScopeResponse(AuditIncidentScopeGrant grant) {
    return new AuditIncidentScopeResponse(
            grant.getId(),
            grant.getOrganizationId(),
            grant.getSubjectUserId(),
            grant.getScopeStart(),
            grant.getScopeEnd(),
            grant.getPurpose(),
            grant.getReason(),
            grant.getRequestedByUserId(),
            grant.getRequestedAt(),
            grant.getStatus())
        .approvedByUserId(grant.getApprovedByUserId())
        .approvedAt(grant.getApprovedAt())
        .usableUntil(grant.getUsableUntil());
  }
}
