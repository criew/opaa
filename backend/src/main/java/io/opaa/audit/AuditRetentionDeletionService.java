package io.opaa.audit;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The single call site of {@code opaa_audit_delete_expired_partitions()}, the monthly retention
 * deletion, called by {@link AuditRetentionScheduler}. Issues no {@code DROP}/{@code DELETE}/{@code
 * TRUNCATE} of its own.
 */
@Service
public class AuditRetentionDeletionService {

  private static final Logger log = LoggerFactory.getLogger(AuditRetentionDeletionService.class);

  private final AuditRetentionSettingsRepository repository;

  public AuditRetentionDeletionService(AuditRetentionSettingsRepository repository) {
    this.repository = repository;
  }

  /**
   * Runs one deletion pass; idempotent. A shortened period takes effect with the next pass, a
   * lengthened one at once and takes nothing back: {@code last_cutoff} never moves backwards.
   */
  @Transactional
  public List<String> runOnce() {
    List<String> droppedPartitions = repository.deleteExpiredPartitions();
    if (!droppedPartitions.isEmpty()) {
      log.info("Audit retention: dropped partitions: {}", droppedPartitions);
    }
    return droppedPartitions;
  }
}
