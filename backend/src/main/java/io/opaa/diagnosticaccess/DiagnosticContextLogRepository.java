package io.opaa.diagnosticaccess;

import io.opaa.api.types.DiagnosticTargetKind;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Persistence for {@link DiagnosticContextLogEntry} with exactly three reads (Leitplanke (g)):
 * {@link #findOwnEntries}, {@link #findByTimeRange} without target-person parameter, {@link
 * #findSingleEntry} by id. Besides, only {@link DiagnosticContextLogSelfDisclosureExporter} reads,
 * for the person's own pseudonym. No aggregate query; {@code
 * DiagnosticContextPurposeLimitationTest} enforces both.
 */
public interface DiagnosticContextLogRepository
    extends JpaRepository<DiagnosticContextLogEntry, UUID> {

  @Query(
      "SELECT e FROM DiagnosticContextLogEntry e WHERE e.organizationId = :organizationId"
          + " AND e.targetKind = :targetKind AND e.targetRef = :targetRef"
          + " ORDER BY e.recordedAt DESC")
  Page<DiagnosticContextLogEntry> findOwnEntries(
      @Param("organizationId") UUID organizationId,
      @Param("targetKind") DiagnosticTargetKind targetKind,
      @Param("targetRef") String targetRef,
      Pageable pageable);

  @Query(
      "SELECT e FROM DiagnosticContextLogEntry e WHERE e.organizationId = :organizationId"
          + " AND e.recordedAt >= :from AND e.recordedAt < :to ORDER BY e.recordedAt DESC")
  Page<DiagnosticContextLogEntry> findByTimeRange(
      @Param("organizationId") UUID organizationId,
      @Param("from") Instant from,
      @Param("to") Instant to,
      Pageable pageable);

  @Query(
      "SELECT e FROM DiagnosticContextLogEntry e WHERE e.organizationId = :organizationId"
          + " AND e.eventId = :eventId")
  Optional<DiagnosticContextLogEntry> findSingleEntry(
      @Param("organizationId") UUID organizationId, @Param("eventId") UUID eventId);
}
