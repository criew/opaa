package io.opaa.audit;

import io.opaa.api.types.ActorKind;
import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.api.types.AuditSubjectKind;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Persistable;

/**
 * One immutable entry of the append-only audit trail (ADR-0059); the binding guarantee is a
 * database privilege restriction. {@code recordedAt} is set only by {@link AuditLogService#record};
 * {@code @PrePersist} refuses an entry without it. {@link #isNew()} is always {@code true} so
 * {@code save} persists, never merges. {@code before}/{@code after} hold JSON limited to {@link
 * AuditEventCatalog}'s keys; actor/subject refs are pseudonym ids, never user ids.
 */
@Entity
@Table(name = "audit_log")
public class AuditLogEntry implements Persistable<UUID> {

  @Id
  @Column(name = "event_id")
  private UUID eventId;

  @Column(name = "recorded_at", nullable = false)
  private Instant recordedAt;

  @Column(name = "organization_id", nullable = false)
  private UUID organizationId;

  @Enumerated(EnumType.STRING)
  @Column(name = "actor_kind", nullable = false, length = 30)
  private ActorKind actorKind;

  @Column(name = "actor_ref", nullable = false)
  private String actorRef;

  @Enumerated(EnumType.STRING)
  @Column(name = "event_type", nullable = false, length = 60)
  private AuditEventType eventType;

  @Enumerated(EnumType.STRING)
  @Column(name = "object_type", nullable = false, length = 30)
  private AuditObjectType objectType;

  @Column(name = "object_id", nullable = false)
  private String objectId;

  @Column(name = "object_label")
  private String objectLabel;

  @Enumerated(EnumType.STRING)
  @Column(name = "subject_kind", length = 10)
  private AuditSubjectKind subjectKind;

  @Column(name = "subject_ref")
  private String subjectRef;

  @Column(name = "before")
  private String before;

  @Column(name = "after")
  private String after;

  @Enumerated(EnumType.STRING)
  @Column(name = "outcome", nullable = false, length = 10)
  private AuditOutcome outcome;

  @Column(name = "reason", length = 1000)
  private String reason;

  @Column(name = "correlation_ref")
  private String correlationRef;

  /**
   * {@link AuditEventCatalog#SCHEMA_VERSION} at writing; {@code null} on entries from before it.
   */
  @Column(name = "schema_version")
  private Short schemaVersion;

  protected AuditLogEntry() {}

  private AuditLogEntry(
      UUID organizationId,
      ActorKind actorKind,
      String actorRef,
      AuditEventType eventType,
      AuditObjectType objectType,
      String objectId,
      String objectLabel,
      AuditSubjectKind subjectKind,
      String subjectRef,
      String before,
      String after,
      AuditOutcome outcome,
      String reason,
      String correlationRef) {
    this.eventId = UUID.randomUUID();
    this.organizationId = organizationId;
    this.actorKind = actorKind;
    this.actorRef = actorRef;
    this.eventType = eventType;
    this.objectType = objectType;
    this.objectId = objectId;
    this.objectLabel = objectLabel;
    this.subjectKind = subjectKind;
    this.subjectRef = subjectRef;
    this.before = before;
    this.after = after;
    this.outcome = outcome;
    this.reason = reason;
    this.correlationRef = correlationRef;
    this.schemaVersion = AuditEventCatalog.SCHEMA_VERSION;
  }

  /**
   * Builds a new entry with no rights subject (e.g. a governance settings change) - {@code
   * subjectKind}/{@code subjectRef} stay null together, satisfying {@code chk_audit_log_subject}.
   */
  public static AuditLogEntry withoutSubject(
      UUID organizationId,
      ActorKind actorKind,
      String actorRef,
      AuditEventType eventType,
      AuditObjectType objectType,
      String objectId,
      String objectLabel,
      String before,
      String after,
      AuditOutcome outcome,
      String reason,
      String correlationRef) {
    return new AuditLogEntry(
        organizationId,
        actorKind,
        actorRef,
        eventType,
        objectType,
        objectId,
        objectLabel,
        null,
        null,
        before,
        after,
        outcome,
        reason,
        correlationRef);
  }

  /** Builds a new entry carrying the affected rights subject (a user or a group). */
  public static AuditLogEntry withSubject(
      UUID organizationId,
      ActorKind actorKind,
      String actorRef,
      AuditEventType eventType,
      AuditObjectType objectType,
      String objectId,
      String objectLabel,
      AuditSubjectKind subjectKind,
      String subjectRef,
      String before,
      String after,
      AuditOutcome outcome,
      String reason,
      String correlationRef) {
    if (subjectKind == null || subjectRef == null) {
      throw new IllegalArgumentException("subjectKind and subjectRef are both required here");
    }
    return new AuditLogEntry(
        organizationId,
        actorKind,
        actorRef,
        eventType,
        objectType,
        objectId,
        objectLabel,
        subjectKind,
        subjectRef,
        before,
        after,
        outcome,
        reason,
        correlationRef);
  }

  /**
   * Replaces the label of an object that belongs to one person by its neutral one, before writing.
   */
  void neutralizeObjectLabel(String neutralLabel) {
    this.objectLabel = neutralLabel;
  }

  /** Replaces the payload by its keys the event catalog lists, before writing. */
  void replacePayload(String before, String after) {
    this.before = before;
    this.after = after;
  }

  /** Sets the moment of recording, once; an entry is never re-stamped. */
  void stampRecordedAt(Instant recordedAt) {
    if (this.recordedAt != null) {
      throw new IllegalStateException("audit entry " + eventId + " is already stamped");
    }
    this.recordedAt = recordedAt;
  }

  @PrePersist
  void onCreate() {
    if (recordedAt == null) {
      throw new IllegalStateException(
          "audit entry " + eventId + " has no recordedAt - record it through AuditLogService");
    }
  }

  /** {@link Persistable#getId()} - same value as {@link #getEventId()}. */
  @Override
  public UUID getId() {
    return eventId;
  }

  /**
   * Always {@code true} - see the class Javadoc for why this entity must never be treated as an
   * update candidate. There is deliberately no code path anywhere that loads an {@code
   * AuditLogEntry} and passes it back to {@code save} - the {@code @Id} being non-null on a brand
   * new instance is otherwise indistinguishable from a reloaded, existing one.
   */
  @Override
  public boolean isNew() {
    return true;
  }

  public UUID getEventId() {
    return eventId;
  }

  public Instant getRecordedAt() {
    return recordedAt;
  }

  public UUID getOrganizationId() {
    return organizationId;
  }

  public ActorKind getActorKind() {
    return actorKind;
  }

  public String getActorRef() {
    return actorRef;
  }

  public AuditEventType getEventType() {
    return eventType;
  }

  public AuditObjectType getObjectType() {
    return objectType;
  }

  public String getObjectId() {
    return objectId;
  }

  public String getObjectLabel() {
    return objectLabel;
  }

  public AuditSubjectKind getSubjectKind() {
    return subjectKind;
  }

  public String getSubjectRef() {
    return subjectRef;
  }

  public String getBefore() {
    return before;
  }

  public String getAfter() {
    return after;
  }

  public AuditOutcome getOutcome() {
    return outcome;
  }

  public String getReason() {
    return reason;
  }

  public String getCorrelationRef() {
    return correlationRef;
  }

  public Short getSchemaVersion() {
    return schemaVersion;
  }
}
