package io.opaa.common;

/**
 * The caller is authenticated but lacks the role, membership or capability a domain operation
 * requires. {@code GlobalExceptionHandler} maps it to {@code 403} with {@link #getMessage()} as
 * user-facing text and, when given, {@link #getCode()} as machine-readable {@code code} (e.g.
 * {@code CAPABILITY_REQUIRED}) and {@link #getReason()} as {@code reason}. Not to be confused with
 * Spring Security's own {@code org.springframework.security.access.AccessDeniedException}.
 */
public class AccessDeniedException extends RuntimeException {

  private final String code;
  private final String reason;

  public AccessDeniedException(String message) {
    this(message, null);
  }

  public AccessDeniedException(String message, String code) {
    this(message, code, null);
  }

  public AccessDeniedException(String message, String code, String reason) {
    super(message);
    this.code = code;
    this.reason = reason;
  }

  /** The stable code the response carries, or {@code null} for a refusal with a message only. */
  public String getCode() {
    return code;
  }

  /**
   * The qualifier of {@link #getCode()} the response carries as {@code reason}, or {@code null}.
   */
  public String getReason() {
    return reason;
  }
}
