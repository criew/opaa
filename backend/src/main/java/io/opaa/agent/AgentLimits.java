package io.opaa.agent;

/**
 * The limits of one agent's run; {@code null} leaves the installation's limit in force. A run takes
 * the lower of a value and the installation's limit.
 */
public record AgentLimits(
    Integer maxToolCalls,
    Integer maxSearchCalls,
    Integer maxDurationSeconds,
    Integer maxCollectedChars) {

  /** Every limit left to the installation. */
  public static final AgentLimits INSTALLATION = new AgentLimits(null, null, null, null);
}
