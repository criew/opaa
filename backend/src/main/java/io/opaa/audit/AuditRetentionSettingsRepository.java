package io.opaa.audit;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Persistence for the singleton {@link AuditRetentionSettings} row and the entry point into the
 * {@code opaa_audit_delete_expired_partitions()} database function - the one and only call in this
 * codebase that can remove anything from {@code audit_log}, and the one this interface deliberately
 * exposes with no parameters, matching the function's own signature ("ein Aufruf, der einzelne
 * Sätze entfernen würde, existiert nicht").
 */
public interface AuditRetentionSettingsRepository
    extends JpaRepository<AuditRetentionSettings, Integer> {

  default Optional<AuditRetentionSettings> findSingleton() {
    return findById(AuditRetentionSettings.SINGLETON_ID);
  }

  /**
   * The only writer of {@code retention_months}: a native {@code UPDATE} of exactly {@code
   * retention_months}/{@code updated_at}, matching the application account's grant. {@code
   * clearAutomatically} lets a re-read see the written row instead of the stale instance read for
   * the Vorher-Wert.
   */
  @Modifying(clearAutomatically = true, flushAutomatically = true)
  @Query(
      value =
          "UPDATE audit_retention_settings SET retention_months = :retentionMonths,"
              + " updated_at = now() WHERE id = 1",
      nativeQuery = true)
  int updateRetentionMonths(@Param("retentionMonths") int retentionMonths);

  /**
   * Invokes the deletion function and returns the names of the monthly partitions dropped (possibly
   * none). Runs in the caller's transaction; the function is {@code SECURITY DEFINER}, so the drops
   * execute as {@code opaa_audit_owner}.
   */
  @Query(value = "SELECT * FROM opaa_audit_delete_expired_partitions()", nativeQuery = true)
  List<String> deleteExpiredPartitions();
}
