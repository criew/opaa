package io.opaa.permission;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * The installation-wide retention period of closed rights-history intervals (ADR-0036, Entscheidung
 * 8; bounds as ADR-0059). {@code lastCutoff} is the forward-only high-water mark of {@link
 * PermissionHistoryRetentionDeletionService} and bounds what a Stichtag reconstruction can answer;
 * {@code accountStateCompleteSince} marks when account-state history became complete. Read-only
 * entity: writes only via {@link PermissionHistoryRetentionSettingsRepository}.
 */
@Entity
@Table(name = "permission_history_retention_settings")
public class PermissionHistoryRetentionSettings {

  /** Always {@code 1} - enforced by {@code chk_permission_history_retention_singleton}. */
  public static final int SINGLETON_ID = 1;

  /** 1 year, mirrored by {@code chk_permission_history_retention_months}. */
  public static final int MIN_RETENTION_MONTHS = 12;

  /** 10 years, mirrored by the same check constraint. */
  public static final int MAX_RETENTION_MONTHS = 120;

  /** 3 years - what a fresh installation is delivered with (ADR-0036, "Zahlen"). */
  public static final int DEFAULT_RETENTION_MONTHS = 36;

  @Id private Integer id;

  @Column(name = "retention_months", insertable = false, updatable = false)
  private int retentionMonths;

  @Column(name = "last_cutoff", insertable = false, updatable = false)
  private Instant lastCutoff;

  @Column(name = "updated_at", insertable = false, updatable = false)
  private Instant updatedAt;

  @Column(name = "account_state_complete_since", insertable = false, updatable = false)
  private Instant accountStateCompleteSince;

  protected PermissionHistoryRetentionSettings() {}

  public Integer getId() {
    return id;
  }

  public int getRetentionMonths() {
    return retentionMonths;
  }

  public Instant getLastCutoff() {
    return lastCutoff;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public Instant getAccountStateCompleteSince() {
    return accountStateCompleteSince;
  }
}
