package io.opaa.query.toolloop;

import java.util.Set;
import java.util.UUID;

/**
 * What an agent brings to a run (ADR-0070), built by {@link AgentRunSpecResolver}. Nothing widens
 * the caller's rights: libraries and tools are intersected with the readable and switched-on ones.
 *
 * @param instruction appended to the fixed rules, never replacing them; {@code null} for none.
 * @param templateIds {@code fill_template} is offered only for those the caller may read.
 */
public record AgentRunSpec(
    UUID agentId,
    int version,
    String instruction,
    Set<UUID> libraryIds,
    Set<String> toolNames,
    AgentLimits limits,
    boolean confirmPlan,
    boolean builtin,
    String name,
    Set<UUID> templateIds) {

  /** A spec without a name to show at the answer and without assigned templates. */
  public AgentRunSpec(
      UUID agentId,
      int version,
      String instruction,
      Set<UUID> libraryIds,
      Set<String> toolNames,
      AgentLimits limits,
      boolean confirmPlan,
      boolean builtin) {
    this(
        agentId,
        version,
        instruction,
        libraryIds,
        toolNames,
        limits,
        confirmPlan,
        builtin,
        null,
        null);
  }

  /** A spec without assigned templates. */
  public AgentRunSpec(
      UUID agentId,
      int version,
      String instruction,
      Set<UUID> libraryIds,
      Set<String> toolNames,
      AgentLimits limits,
      boolean confirmPlan,
      boolean builtin,
      String name) {
    this(
        agentId,
        version,
        instruction,
        libraryIds,
        toolNames,
        limits,
        confirmPlan,
        builtin,
        name,
        null);
  }

  public AgentRunSpec {
    libraryIds = libraryIds == null ? Set.of() : Set.copyOf(libraryIds);
    toolNames = toolNames == null ? Set.of() : Set.copyOf(toolNames);
    limits = limits == null ? AgentLimits.SYSTEM : limits;
    templateIds = templateIds == null ? Set.of() : Set.copyOf(templateIds);
  }
}
