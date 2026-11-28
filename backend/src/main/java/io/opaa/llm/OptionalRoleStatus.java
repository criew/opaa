package io.opaa.llm;

/**
 * Readable state of an optional role for the administration pages; never carries the key. {@code
 * baseUrl} is {@code null} while unset or rejected ({@code baseUrlRejected}, only with {@code
 * UNCONFIGURED}). {@code diagnostic} is technical English without sent content or response body.
 * {@code timedOut} is only ever {@code true} for {@link OptionalRoleState#UNREACHABLE}.
 */
public record OptionalRoleStatus(
    OptionalRoleState state,
    String baseUrl,
    String modelIdentifier,
    String diagnostic,
    boolean timedOut,
    boolean baseUrlRejected) {

  /** Convenience for every state but a rejected base address. */
  public OptionalRoleStatus(
      OptionalRoleState state,
      String baseUrl,
      String modelIdentifier,
      String diagnostic,
      boolean timedOut) {
    this(state, baseUrl, modelIdentifier, diagnostic, timedOut, false);
  }

  /** Convenience for every state but a timed-out {@link OptionalRoleState#UNREACHABLE}. */
  public OptionalRoleStatus(
      OptionalRoleState state, String baseUrl, String modelIdentifier, String diagnostic) {
    this(state, baseUrl, modelIdentifier, diagnostic, false);
  }

  /** The role is switched off. */
  public static OptionalRoleStatus disabled() {
    return new OptionalRoleStatus(OptionalRoleState.DISABLED, null, null, null);
  }
}
