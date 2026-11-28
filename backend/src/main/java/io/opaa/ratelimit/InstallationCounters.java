package io.opaa.ratelimit;

import io.opaa.ratelimit.RateLimitService.Decision;
import java.time.Duration;

/**
 * Counters all instances share (ADR-0053, Entscheidung 12): one per key and window length, by
 * database clock; the sliding window is estimated from the current and the weighted previous fixed
 * window, identically on every instance. A key names a limit or a channel, never a client, token or
 * person, so no per-person usage is persisted.
 */
public interface InstallationCounters {

  /**
   * Counts one event under {@code key} if fewer than {@code max} lie in the sliding window of
   * {@code window}; a refusal is not counted and names the seconds until the estimate has room.
   */
  Decision tryCount(String key, Duration window, int max);

  /** Gives back the event {@code granted} counted, while its fixed window is still the current. */
  void release(String key, Duration window, Decision granted);

  /** Counts one event under {@code key} without a bound and returns the estimate including it. */
  double count(String key, Duration window);

  /**
   * Claims the quiet period after an alert raised from {@code key}: {@code true} for exactly one
   * caller of the installation until {@code quietFor} has passed.
   */
  boolean claimQuietPeriod(String key, Duration window, Duration quietFor);

  /** Forgets the counter and its quiet period - for a test, and for nothing else. */
  void reset(String key, Duration window);
}
