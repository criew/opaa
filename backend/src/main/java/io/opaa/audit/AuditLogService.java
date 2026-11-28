package io.opaa.audit;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.common.DatabaseClock;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The write interface for audit entries. {@link #record} joins the caller's transaction, so the
 * entry commits or rolls back with the triggering operation. {@code recordedAt} comes from the
 * {@link DatabaseClock} inside that transaction (ADR-0053, Entscheidung 9). Payload keys not in
 * {@link AuditEventCatalog} are dropped and counted in {@value #DROPPED_METRIC}, or refuse the
 * write with {@link AuditPayloadProperties#rejectUnlisted()}.
 */
@Service
public class AuditLogService {

  private static final Logger log = LoggerFactory.getLogger(AuditLogService.class);

  static final String DROPPED_METRIC = "opaa.audit.payload.dropped";

  private final AuditLogRepository auditLogRepository;
  private final DatabaseClock databaseClock;
  private final ObjectProvider<PersonalAuditObjects> personalObjects;
  private final ObjectProvider<AuditPayloadKeys> derivedPayloadKeys;
  private final AuditPayloadProperties payloadProperties;
  private final Map<AuditEventType, Counter> dropped = new EnumMap<>(AuditEventType.class);

  public AuditLogService(
      AuditLogRepository auditLogRepository,
      DatabaseClock databaseClock,
      ObjectProvider<PersonalAuditObjects> personalObjects,
      ObjectProvider<AuditPayloadKeys> derivedPayloadKeys,
      AuditPayloadProperties payloadProperties,
      MeterRegistry meterRegistry) {
    this.auditLogRepository = auditLogRepository;
    this.databaseClock = databaseClock;
    this.personalObjects = personalObjects;
    this.derivedPayloadKeys = derivedPayloadKeys;
    this.payloadProperties = payloadProperties;
    for (AuditEventType type : AuditEventType.values()) {
      dropped.put(
          type,
          Counter.builder(DROPPED_METRIC)
              .description(
                  "Audit entries written without payload keys the event catalog does not list")
              .tag("event_type", type.name())
              .register(meterRegistry));
    }
  }

  /**
   * Persists {@code entry}. Participates in the caller's ambient transaction if one is open (see
   * class Javadoc); if none is open, the clock reading and the write commit together in a
   * transaction of their own. An object that belongs to one person is written under its neutral
   * label, whatever label the caller passed ({@link PersonalAuditObjects}).
   */
  @Transactional
  public AuditLogEntry record(AuditLogEntry entry) {
    for (PersonalAuditObjects port : personalObjects.orderedStream().toList()) {
      String neutral =
          port.personal(entry.getObjectType(), List.of(entry.getObjectId()))
              .get(entry.getObjectId());
      if (neutral != null) {
        entry.neutralizeObjectLabel(neutral);
        break;
      }
    }
    keepListedPayloadKeys(entry);
    entry.stampRecordedAt(databaseClock.now());
    return auditLogRepository.save(entry);
  }

  private void keepListedPayloadKeys(AuditLogEntry entry) {
    Set<String> listed =
        AuditEventCatalog.listedKeys(
            entry.getEventType(), derivedPayloadKeys.orderedStream().toList());
    Set<String> unlisted =
        AuditEventCatalog.unlistedKeys(listed, entry.getBefore(), entry.getAfter());
    if (unlisted.isEmpty()) {
      return;
    }
    if (payloadProperties.rejectUnlisted()) {
      throw new IllegalStateException(
          "Audit payload keys "
              + unlisted
              + " are not listed for "
              + entry.getEventType()
              + " in AuditEventCatalog");
    }
    log.error(
        "Dropped audit payload keys {} not listed for {} in AuditEventCatalog",
        unlisted,
        entry.getEventType());
    dropped.get(entry.getEventType()).increment();
    entry.replacePayload(
        AuditEventCatalog.listedOnly(listed, entry.getBefore()),
        AuditEventCatalog.listedOnly(listed, entry.getAfter()));
  }
}
