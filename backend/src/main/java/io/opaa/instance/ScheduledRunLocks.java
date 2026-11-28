package io.opaa.instance;

/**
 * Lock periods of every {@code @SchedulerLock} (ADR-0053, Entscheidung 7). {@code lockAtLeastFor}
 * covers clock skew between instances firing the same cron and stays below the interval; a
 * fixed-delay run covers its interval minus a margin. {@code lockAtMostFor} only rescues a lock of a
 * dead instance and lies well above the longest expected run.
 */
public final class ScheduledRunLocks {

  /**
   * For a run whose cron the operator may set, or which fires every minute: half the shortest cron
   * interval, still far above the clock skew of hosts synchronised by NTP.
   */
  public static final String AT_LEAST_FOR_MINUTE = "PT30S";

  /** For an hourly cron: a scheduler thread late by minutes still finds the hour's lock held. */
  public static final String AT_LEAST_FOR_HOURLY = "PT5M";

  /** For a cron every ten minutes: half the interval, so a late scheduler thread finds it held. */
  public static final String AT_LEAST_FOR_TEN_MINUTES = "PT5M";

  /**
   * For a daily or monthly cron: covers a scheduler thread held up by the other night runs, whose
   * mail steps alone may take their budget of minutes each.
   */
  public static final String AT_LEAST_FOR_DAILY = "PT30M";

  /** For a short run - a few statements or one tick - that a dead instance may block at most. */
  public static final String AT_MOST_FOR_SHORT = "PT10M";

  /** For a night run that sends, deletes or reconciles in batches. */
  public static final String AT_MOST_FOR_NIGHTLY = "PT2H";

  /** The default of {@code @EnableSchedulerLock}; every method names its own value anyway. */
  static final String DEFAULT_AT_MOST_FOR = AT_MOST_FOR_SHORT;

  private ScheduledRunLocks() {}
}
