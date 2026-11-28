package io.opaa.audit;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;

/**
 * The single, system-wide retention row. {@code retentionMonths} is bounded 12..120 by {@code
 * chk_audit_retention_settings_months}; {@code lastCutoff}/{@code lastRunMonth} are written only by
 * {@code opaa_audit_delete_expired_partitions()}. Read-only entity: writes go through {@link
 * AuditRetentionSettingsRepository#updateRetentionMonths}, since a dirty-checked {@code UPDATE} of
 * all columns would fail against the restricted grant.
 */
@Entity
@Table(name = "audit_retention_settings")
public class AuditRetentionSettings {

  /**
   * Always {@code 1} - see the class Javadoc; enforced by {@code
   * chk_audit_retention_settings_singleton}.
   */
  public static final int SINGLETON_ID = 1;

  @Id private Integer id;

  @Column(name = "retention_months", insertable = false, updatable = false)
  private int retentionMonths;

  @Column(name = "last_cutoff", insertable = false, updatable = false)
  private Instant lastCutoff;

  @Column(name = "last_run_month", insertable = false, updatable = false)
  private LocalDate lastRunMonth;

  @Column(name = "updated_at", insertable = false, updatable = false)
  private Instant updatedAt;

  protected AuditRetentionSettings() {}

  public Integer getId() {
    return id;
  }

  public int getRetentionMonths() {
    return retentionMonths;
  }

  public Instant getLastCutoff() {
    return lastCutoff;
  }

  public LocalDate getLastRunMonth() {
    return lastRunMonth;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }
}
