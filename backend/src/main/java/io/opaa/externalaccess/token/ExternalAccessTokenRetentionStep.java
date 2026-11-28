package io.opaa.externalaccess.token;

import io.opaa.account.LocalAccountMaintenanceStep;
import io.opaa.audit.AuditRetentionSettingsService;
import java.time.Instant;
import java.time.ZoneOffset;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Removes dead token rows once the audit retention has run out over them (ADR-0035), measured from
 * {@code lapseRecordedAt}, the same start the audit entry counts from: never before, never after.
 */
@Component
@Order(42)
public class ExternalAccessTokenRetentionStep implements LocalAccountMaintenanceStep {

  private static final Logger log = LoggerFactory.getLogger(ExternalAccessTokenRetentionStep.class);

  private final ExternalAccessTokenRepository tokens;
  private final AuditRetentionSettingsService retention;

  public ExternalAccessTokenRetentionStep(
      ExternalAccessTokenRepository tokens, AuditRetentionSettingsService retention) {
    this.tokens = tokens;
    this.retention = retention;
  }

  @Override
  public String name() {
    return "external-access-token-retention";
  }

  @Override
  @Transactional
  public void run(Instant now) {
    int months = retention.currentRetentionMonths();
    Instant cutoff = now.atOffset(ZoneOffset.UTC).minusMonths(months).toInstant();
    int removed = tokens.deleteLapsedBefore(cutoff);
    if (removed > 0) {
      log.info(
          "External access tokens: removed {} row(s) that stopped working before {} ({} months"
              + " retention)",
          removed,
          cutoff,
          months);
    }
  }
}
