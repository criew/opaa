package io.opaa.observability;

/**
 * Marks a health group whose every contributor calls no foreign service, so {@link
 * HealthGroupMetricsConfiguration} reads it every {@link
 * HealthGroupMetricsConfiguration#LOCAL_INTERVAL}; unmarked groups only every {@link
 * HealthGroupMetricsConfiguration#INTERVAL}.
 */
public interface LocalHealthGroup {

  /** The name of the health group. */
  String healthGroup();
}
