package io.opaa.audit;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Retention of an incident scope grant: until the end of the calendar year {@code
 * incidentScopeRetentionYears} after its usability ended ({@code usable_until}, or for a never
 * approved request its request time plus {@link AuditIncidentScopeGrant#USABLE_WINDOW}). Default
 * one year (§ 76 Abs. 4 BDSG), bounds in {@link AuditIncidentScopeRetentionSettings}.
 *
 * @param incidentScopeRetentionYears calendar years after the end of usability until deletion, 1 to
 *     10
 */
public record AuditIncidentScopeRetention(int incidentScopeRetentionYears) {

  public static final int DEFAULT_YEARS = 1;
  public static final int MIN_YEARS = 1;
  public static final int MAX_YEARS = 10;

  public AuditIncidentScopeRetention {
    if (incidentScopeRetentionYears < MIN_YEARS || incidentScopeRetentionYears > MAX_YEARS) {
      throw new IllegalArgumentException(
          "incidentScopeRetentionYears must lie between "
              + MIN_YEARS
              + " and "
              + MAX_YEARS
              + ", got "
              + incidentScopeRetentionYears);
    }
  }

  /** The factory default, in force while the administration set none. */
  public static AuditIncidentScopeRetention defaults() {
    return new AuditIncidentScopeRetention(DEFAULT_YEARS);
  }

  /**
   * A grant whose usability ended before this instant is due for deletion at {@code now}: the start
   * of the calendar year {@code incidentScopeRetentionYears} before the current one, in {@code
   * zone}.
   */
  public Instant deletionCutoff(Instant now, ZoneId zone) {
    int currentYear = LocalDate.ofInstant(now, zone).getYear();
    return LocalDate.of(currentYear - incidentScopeRetentionYears, 1, 1)
        .atStartOfDay(zone)
        .toInstant();
  }
}
