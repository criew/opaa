package io.opaa.audit;

import io.opaa.api.types.ActorKind;
import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.api.types.AuditSubjectKind;
import io.opaa.observability.RequestIds;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Entry point for writing an audit event: pseudonymises actor/subject via {@link
 * AuditActorPseudonymService} and writes via {@link AuditLogService#record}, joining the caller's
 * transaction; only {@link #recordAuditLogAccess} runs with {@code Propagation.NOT_SUPPORTED}.
 * {@code before}/{@code after} are serialised with a locally owned {@link JsonMapper}; a {@code
 * null} or empty map becomes a {@code null} column.
 */
@Service
public class AuditEventRecorder {

  /**
   * {@code object_id} every self-log entry carries - {@code audit_log} is a singleton per
   * organization, not an entity with its own id.
   */
  private static final String AUDIT_LOG_SELF_OBJECT_ID = "audit_log";

  /** {@code object_id} of every read of the connection log - a protocol like {@code audit_log}. */
  private static final String CONNECTION_LOG_OBJECT_ID = "connection_log";

  private final AuditLogService auditLogService;
  private final AuditActorPseudonymService pseudonymService;
  private final JsonMapper jsonMapper = JsonMapper.builder().build();

  public AuditEventRecorder(
      AuditLogService auditLogService, AuditActorPseudonymService pseudonymService) {
    this.auditLogService = auditLogService;
    this.pseudonymService = pseudonymService;
  }

  /**
   * Records an event caused by a person, with no affected rights subject: {@code event} must carry
   * {@link AuditEvent.Builder#actor} and no {@link AuditEvent.Builder#subject}. The correlation ref
   * is the event's own {@link AuditEvent.Builder#correlationRef}, else the one {@link
   * AuditCorrelation} binds, else the request's ({@link #orRequest}).
   */
  public void recordUserAction(AuditEvent event) {
    UUID actorUserId = requireUserActor(event);
    requireNoSubject(event, "recordUserAction");
    String actorRef = pseudonymService.pseudonymFor(actorUserId, event.organizationId()).toString();
    String correlationRef =
        orRequest(
            event.correlationRef() != null ? event.correlationRef() : AuditCorrelation.current());
    auditLogService.record(
        AuditLogEntry.withoutSubject(
            event.organizationId(),
            ActorKind.USER,
            actorRef,
            event.eventType(),
            event.objectType(),
            event.objectId().toString(),
            event.objectLabel(),
            toJson(event.before()),
            toJson(event.after()),
            event.outcome(),
            event.reason(),
            correlationRef));
  }

  /**
   * Records an event caused by a person ({@link AuditEvent.Builder#actor}) that additionally names
   * the affected rights subject - a user (pseudonymised the same way the actor is) or a group
   * (referenced by its plain id, since a group is not a person and needs no pseudonymisation).
   * {@code event} must have been built with both {@link AuditEvent.Builder#actor} and {@link
   * AuditEvent.Builder#subject}.
   */
  public void recordUserActionOnSubject(AuditEvent event) {
    UUID actorUserId = requireUserActor(event);
    UUID subjectId = Objects.requireNonNull(event.subjectId(), "subject");
    AuditSubjectKind subjectKind = Objects.requireNonNull(event.subjectKind(), "subject");
    requireNoCorrelationRef(event, "recordUserActionOnSubject");
    String actorRef = pseudonymService.pseudonymFor(actorUserId, event.organizationId()).toString();
    String subjectRef =
        subjectKind == AuditSubjectKind.USER
            ? pseudonymService.pseudonymFor(subjectId, event.organizationId()).toString()
            : subjectId.toString();
    auditLogService.record(
        AuditLogEntry.withSubject(
            event.organizationId(),
            ActorKind.USER,
            actorRef,
            event.eventType(),
            event.objectType(),
            event.objectId().toString(),
            event.objectLabel(),
            subjectKind,
            subjectRef,
            toJson(event.before()),
            toJson(event.after()),
            event.outcome(),
            event.reason(),
            orRequest(null)));
  }

  /**
   * Records an act of a person on her own account that belongs to one operation: actor, subject and
   * object ({@code USER_ACCOUNT}) are her pseudonym, {@link AuditEvent.Builder#correlationRef}
   * links the entries of the operation (the self-disclosure's start and end). {@code event} must
   * have been built with {@link AuditEvent.Builder#actor}, the object {@code USER_ACCOUNT} with the
   * person's pseudonym from {@link #pseudonymFor} (as every account event) and no subject.
   */
  public void recordOwnAccountAction(AuditEvent event) {
    UUID actorUserId = requireUserActor(event);
    requireNoSubject(event, "recordOwnAccountAction");
    String pseudonym =
        pseudonymService.pseudonymFor(actorUserId, event.organizationId()).toString();
    if (event.objectType() != AuditObjectType.USER_ACCOUNT
        || !pseudonym.equals(event.objectId().toString())) {
      throw new IllegalArgumentException(
          "recordOwnAccountAction records the person's own account: object USER_ACCOUNT with her"
              + " pseudonym");
    }
    auditLogService.record(
        AuditLogEntry.withSubject(
            event.organizationId(),
            ActorKind.USER,
            pseudonym,
            event.eventType(),
            AuditObjectType.USER_ACCOUNT,
            pseudonym,
            null,
            AuditSubjectKind.USER,
            pseudonym,
            toJson(event.before()),
            toJson(event.after()),
            event.outcome(),
            null,
            orRequest(event.correlationRef())));
  }

  /**
   * Records an event with no acting person, such as a directory synchronisation run. {@code event}
   * must carry {@link AuditEvent.Builder#actorRef}, a fixed, non-pseudonymised process label;
   * {@link AuditEvent.Builder#subject} is optional.
   */
  public void recordSystemProcessAction(AuditEvent event) {
    String actorRef = Objects.requireNonNull(event.actorRef(), "actorRef");
    if (event.subjectKind() == null) {
      auditLogService.record(
          AuditLogEntry.withoutSubject(
              event.organizationId(),
              ActorKind.SYSTEM_PROCESS,
              actorRef,
              event.eventType(),
              event.objectType(),
              event.objectId().toString(),
              event.objectLabel(),
              toJson(event.before()),
              toJson(event.after()),
              event.outcome(),
              event.reason(),
              orRequest(event.correlationRef())));
      return;
    }
    UUID subjectId = Objects.requireNonNull(event.subjectId(), "subject");
    String subjectRef =
        event.subjectKind() == AuditSubjectKind.USER
            ? pseudonymService.pseudonymFor(subjectId, event.organizationId()).toString()
            : subjectId.toString();
    auditLogService.record(
        AuditLogEntry.withSubject(
            event.organizationId(),
            ActorKind.SYSTEM_PROCESS,
            actorRef,
            event.eventType(),
            event.objectType(),
            event.objectId().toString(),
            event.objectLabel(),
            event.subjectKind(),
            subjectRef,
            toJson(event.before()),
            toJson(event.after()),
            event.outcome(),
            event.reason(),
            orRequest(event.correlationRef())));
  }

  /**
   * {@code correlationRef}, or the reference of the request being served when it is empty: the
   * entries one call writes form one operation of the protocol, findable by the request id.
   */
  private static String orRequest(String correlationRef) {
    return correlationRef != null ? correlationRef : RequestIds.auditReference();
  }

  private static UUID requireUserActor(AuditEvent event) {
    return Objects.requireNonNull(event.actorUserId(), "actor");
  }

  /**
   * A subject silently dropped would be the compliance-log equivalent of a swallowed field: the
   * caller believed it was recording who was affected, and nothing about the resulting row says
   * otherwise. Rejects instead of ignoring so a caller that meant {@code recordUserActionOnSubject}
   * finds out at the call it made, not by an absent column later.
   */
  private static void requireNoSubject(AuditEvent event, String methodName) {
    if (event.subjectKind() != null || event.subjectId() != null) {
      throw new IllegalArgumentException(
          methodName
              + " does not carry a subject - use recordUserActionOnSubject for an event built"
              + " with AuditEvent.Builder#subject");
    }
  }

  /**
   * A subject-carrying user action is always a single rights change, never one entry of a batch - a
   * caller setting a {@code correlationRef} on one has mixed up which builder path it meant, and
   * silently ignoring the field would hide that mistake instead of failing the call that made it.
   */
  private static void requireNoCorrelationRef(AuditEvent event, String methodName) {
    if (event.correlationRef() != null) {
      throw new IllegalArgumentException(
          methodName + " does not carry a correlationRef - only recordSystemProcessAction does");
    }
  }

  /**
   * The self-log entry for one access attempt against {@code audit_log}: {@code outcome} SUCCESS,
   * DENIED or FAILURE; {@code scope} goes into {@code after}; {@code object_id} is {@link
   * #AUDIT_LOG_SELF_OBJECT_ID}. {@code Propagation.NOT_SUPPORTED} suspends any ambient transaction,
   * so the entry commits on its own and survives a caller's rollback.
   */
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  public void recordAuditLogAccess(
      UUID organizationId,
      UUID actorUserId,
      Map<String, Object> scope,
      AuditOutcome outcome,
      String reason) {
    String actorRef = pseudonymService.pseudonymFor(actorUserId, organizationId).toString();
    auditLogService.record(
        AuditLogEntry.withoutSubject(
            organizationId,
            ActorKind.USER,
            actorRef,
            AuditEventType.AUDIT_LOG_ACCESSED,
            AuditObjectType.AUDIT_LOG,
            AUDIT_LOG_SELF_OBJECT_ID,
            null,
            null,
            toJson(scope),
            outcome,
            reason,
            orRequest(null)));
  }

  /**
   * The entry for one Stichtagsauskunft out of the Rechtehistorie, rejected attempts included - the
   * counterpart of {@link #recordAuditLogAccess} for the second revision holding. Unlike that one,
   * the object is the queried library or space, so the retrieval is found again through the object
   * access path; {@code scope} carries the window and lands in {@code after}. Carries the same
   * {@code Propagation.NOT_SUPPORTED} and for the same reason.
   */
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  public void recordPermissionHistoryAccess(
      UUID organizationId,
      UUID actorUserId,
      AuditObjectType objectType,
      UUID objectId,
      Map<String, Object> scope,
      AuditOutcome outcome,
      String reason) {
    String actorRef = pseudonymService.pseudonymFor(actorUserId, organizationId).toString();
    auditLogService.record(
        AuditLogEntry.withoutSubject(
            organizationId,
            ActorKind.USER,
            actorRef,
            AuditEventType.PERMISSION_HISTORY_ACCESSED,
            objectType,
            objectId == null ? "unknown" : objectId.toString(),
            null,
            null,
            toJson(scope),
            outcome,
            reason,
            orRequest(null)));
  }

  /**
   * The entry for one read of the connection log (ADR-0041, Entscheidung 7), rejected attempts
   * included; the counterpart of {@link #recordAuditLogAccess} for that protocol, with the same
   * {@code Propagation.NOT_SUPPORTED}. The object is the connection log itself, {@code scope} lands
   * in {@code after}.
   */
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  public void recordConnectionLogAccess(
      UUID organizationId,
      UUID actorUserId,
      Map<String, Object> scope,
      AuditOutcome outcome,
      String reason) {
    String actorRef = pseudonymService.pseudonymFor(actorUserId, organizationId).toString();
    auditLogService.record(
        AuditLogEntry.withoutSubject(
            organizationId,
            ActorKind.USER,
            actorRef,
            AuditEventType.CONNECTION_LOG_ACCESSED,
            AuditObjectType.AUDIT_LOG,
            CONNECTION_LOG_OBJECT_ID,
            null,
            null,
            toJson(scope),
            outcome,
            reason,
            orRequest(null)));
  }

  /**
   * The pseudonym id for {@code userId} - exposed so a caller whose {@code object} <em>is</em> the
   * same person as the {@code subject} can pass that one pseudonym as both {@code objectId} and
   * {@code subjectId}, instead of the real {@code userId} as {@code objectId}. Using the real id
   * there would place both the plain id and its pseudonym in the same row, trivially reversing
   * every other entry's pseudonymisation for that person.
   */
  public UUID pseudonymFor(UUID userId, UUID organizationId) {
    return pseudonymService.pseudonymFor(userId, organizationId);
  }

  private String toJson(Map<String, Object> value) {
    if (value == null || value.isEmpty()) {
      return null;
    }
    return jsonMapper.writeValueAsString(value);
  }
}
