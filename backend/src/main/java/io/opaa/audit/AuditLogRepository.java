package io.opaa.audit;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Persistence for {@link AuditLogEntry}; {@code save} is only called with new entries, and {@code
 * delete} is a no-op because {@link AuditLogEntry#isNew()} is always {@code true}. The binding
 * immutability guarantee is the database ownership restriction (ADR-0015). Package-private so that
 * only {@link AuditQueryService} and {@link AuditLogService} can reach the unbounded inherited
 * reads, enforced by {@code AuditFunnelStructureTest}.
 */
interface AuditLogRepository extends JpaRepository<AuditLogEntry, UUID> {

  /**
   * The revision access paths. Every {@link Pageable} is built by {@link AuditQueryService} (fixed
   * sort on {@code recordedAt}, capped page size). The only filter on {@code actorRef} is the
   * bounded incident-scope query {@code findByOrganizationIdAndActorRefAndRecordedAtBetween}.
   */
  Page<AuditLogEntry> findByOrganizationIdAndObjectTypeAndObjectIdAndRecordedAtBetween(
      UUID organizationId,
      AuditObjectType objectType,
      String objectId,
      Instant from,
      Instant to,
      Pageable pageable);

  Page<AuditLogEntry> findByOrganizationIdAndRecordedAtBetween(
      UUID organizationId, Instant from, Instant to, Pageable pageable);

  Page<AuditLogEntry> findByOrganizationIdAndEventTypeAndRecordedAtBetween(
      UUID organizationId, AuditEventType eventType, Instant from, Instant to, Pageable pageable);

  Page<AuditLogEntry> findByOrganizationIdAndCorrelationRefAndRecordedAtBetween(
      UUID organizationId, String correlationRef, Instant from, Instant to, Pageable pageable);

  /** The technically bounded incident-scope path - see the interface Javadoc above. */
  Page<AuditLogEntry> findByOrganizationIdAndActorRefAndRecordedAtBetween(
      UUID organizationId, String actorRef, Instant from, Instant to, Pageable pageable);
}
