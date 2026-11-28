package io.opaa.audit.web;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.audit.AuditEvent;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.audit.AuditQueryService;
import io.opaa.auth.CurrentUser;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Records a state-changing administrative call exactly once: {@code SUCCESS} with {@code requested}
 * plus the counters of the result, or on any {@code RuntimeException} {@code FAILURE} with {@code
 * requested} and the message capped to {@code audit_log.reason} (what a broken-off run already
 * committed is not visible). The exception is rethrown unchanged; a failure writing the event is
 * logged and attached as suppressed. No transaction surrounds {@link #run}.
 */
public class AuditedAdminCall {

  private static final Logger log = LoggerFactory.getLogger(AuditedAdminCall.class);

  private final AuditEventRecorder auditEventRecorder;

  public AuditedAdminCall(AuditEventRecorder auditEventRecorder) {
    this.auditEventRecorder = auditEventRecorder;
  }

  public <R> R run(
      CurrentUser caller,
      AuditEventType type,
      AuditObjectType objectType,
      UUID objectId,
      String objectLabel,
      Map<String, Object> requested,
      Supplier<R> call,
      Function<R, Map<String, Object>> counters) {
    AuditEvent.Builder event =
        AuditEvent.builder()
            .organizationId(caller.organizationId())
            .actor(caller.id())
            .type(type)
            .object(objectType, objectId, objectLabel);
    R result;
    try {
      result = call.get();
    } catch (RuntimeException ex) {
      try {
        auditEventRecorder.recordUserAction(
            event
                .after(withoutNullValues(requested))
                .outcome(AuditOutcome.FAILURE)
                .reason(capReason(ex.getMessage()))
                .build());
      } catch (RuntimeException loggingFailure) {
        log.error(
            "Failed to write the audit event for a rejected {} call - the rejection is still"
                + " reported correctly, but this call is missing its audit_log entry",
            type,
            loggingFailure);
        ex.addSuppressed(loggingFailure);
      }
      throw ex;
    }
    Map<String, Object> after = withoutNullValues(requested);
    after.putAll(counters.apply(result));
    auditEventRecorder.recordUserAction(event.after(after).outcome(AuditOutcome.SUCCESS).build());
    return result;
  }

  /**
   * {@code audit_log.reason} is bounded by {@link AuditQueryService#MAX_REASON_LENGTH}; an overlong
   * technical message would otherwise fail the insert and cost the call its one entry.
   */
  private static String capReason(String reason) {
    return reason == null || reason.length() <= AuditQueryService.MAX_REASON_LENGTH
        ? reason
        : reason.substring(0, AuditQueryService.MAX_REASON_LENGTH);
  }

  /**
   * {@link AuditEvent} copies {@code after} via {@link Map#copyOf}, which rejects {@code null}
   * values - an omitted optional request field is simply absent from the event.
   */
  private static Map<String, Object> withoutNullValues(Map<String, Object> values) {
    Map<String, Object> copy = new LinkedHashMap<>();
    values.forEach(
        (key, value) -> {
          if (value != null) {
            copy.put(key, value);
          }
        });
    return copy;
  }
}
