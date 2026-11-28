package io.opaa.llm;

import java.time.Clock;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.TaskScheduler;

/**
 * Probes an optional role after startup and after every change (ADR-0065, Entscheidung 6), logging
 * an enabled but unusable role at {@code ERROR}; contacts nothing while the operation disallows it.
 * Runs on the role's probe scheduler, off the event thread; the application starts regardless.
 */
public class OptionalRoleStartupCheck implements ApplicationListener<ApplicationReadyEvent> {

  private static final Logger log = LoggerFactory.getLogger(OptionalRoleStartupCheck.class);

  private final OptionalModelRole<?> role;
  private final ModelRoleSettingsChangedEvent.Role changes;
  private final String name;
  private final String consequence;
  private final TaskScheduler probeScheduler;
  private final Clock clock;

  /**
   * @param name the role at the start of a log line, e.g. {@code "Rerank"}
   * @param consequence what the application does while the role is unusable, one sentence
   */
  public OptionalRoleStartupCheck(
      OptionalModelRole<?> role,
      ModelRoleSettingsChangedEvent.Role changes,
      String name,
      String consequence,
      TaskScheduler probeScheduler,
      Clock clock) {
    this.role = role;
    this.changes = changes;
    this.name = name;
    this.consequence = consequence;
    this.probeScheduler = probeScheduler;
    this.clock = clock;
  }

  @Override
  public void onApplicationEvent(ApplicationReadyEvent event) {
    if (role.operationAllows()) {
      probeScheduler.schedule(this::probeAndReport, Instant.now(clock));
    }
  }

  /** A role changed in the model administration is probed at once, off the request thread. */
  @EventListener
  void onSettingsChanged(ModelRoleSettingsChangedEvent event) {
    if (event.role() == changes && role.operationAllows()) {
      probeScheduler.schedule(this::probeAndReport, Instant.now(clock));
    }
  }

  void probeAndReport() {
    OptionalRoleStatus status = role.refresh();
    if (status.state() == OptionalRoleState.UNCONFIGURED
        || status.state() == OptionalRoleState.UNREACHABLE) {
      log.error(
          "{} role is switched on but not usable (state {}{}): {}. Endpoint: {}. {}",
          name,
          status.state(),
          // A timeout means the endpoint accepted the connection but did not answer in time: a
          // tuning question, not evidence the endpoint is down.
          status.timedOut() ? ", timed out rather than unreachable" : "",
          status.diagnostic(),
          endpointForLog(status),
          consequence);
      return;
    }
    log.info("{} role state: {}", name, status.state());
  }

  /**
   * The address as far as it may be written to a log file: an address refused for carrying
   * credentials is named as refused, never reproduced, and query and fragment are left out.
   */
  private static String endpointForLog(OptionalRoleStatus status) {
    if (status.baseUrlRejected()) {
      return "(rejected: the configured address carries credentials)";
    }
    return status.baseUrl() == null
        ? "(none configured)"
        : ModelEndpointUri.withoutSecrets(status.baseUrl());
  }
}
