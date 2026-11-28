package io.opaa.instance;

import java.util.UUID;
import javax.sql.DataSource;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.provider.jdbctemplate.JdbcTemplateLockProvider;
import net.javacrumbs.shedlock.spring.annotation.EnableSchedulerLock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * Lock every {@code @Scheduled} run takes (ADR-0053, Entscheidung 7): a {@code shedlock} row per run,
 * by database clock, taken on the method proxy; a run finding it held is skipped, not queued. Not
 * "exactly once": a run longer than {@code lockAtMostFor} can start twice, so every external effect
 * stands behind a committed database marker. Lock periods: {@link ScheduledRunLocks}.
 */
@Configuration
@EnableSchedulerLock(defaultLockAtMostFor = ScheduledRunLocks.DEFAULT_AT_MOST_FOR)
public class ScheduledRunLockConfiguration {

  /** The lock table of the foundation migration. */
  static final String TABLE = "shedlock";

  @Bean
  LockProvider scheduledRunLockProvider(
      DataSource dataSource, PlatformTransactionManager transactionManager) {
    return ScheduledRunLockAcquisitions.recording(
        new JdbcTemplateLockProvider(
            JdbcTemplateLockProvider.Configuration.builder()
                .withJdbcTemplate(new JdbcTemplate(dataSource))
                .withTransactionManager(transactionManager)
                .withTableName(TABLE)
                .withLockedByValue(lockedBy())
                .usingDbTime()
                .build()));
  }

  /**
   * The host name plus a value of this process: two processes on one host must not release each
   * other's locks, which ShedLock matches by this value.
   */
  static String lockedBy() {
    return InstanceConfiguration.hostName() + "/" + UUID.randomUUID();
  }
}
