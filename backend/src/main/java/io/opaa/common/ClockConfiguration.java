package io.opaa.common;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * The wall clock every service reads the current time from, replaceable in tests; server local
 * time, the zone of {@code @Scheduled(cron = ...)} and of dates in mails. Entity stamps such as
 * {@code createdAt} stay outside it. A point in time another instance compares comes from the
 * {@link DatabaseClock} (ADR-0053, Entscheidung 9).
 */
@Configuration
public class ClockConfiguration {

  @Bean
  Clock clock() {
    return Clock.systemDefaultZone();
  }
}
