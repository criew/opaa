package io.opaa.agent;

import io.opaa.api.types.AgentPlanStep;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * The agent directory of one organization for the staff council: objects, never people (no owner,
 * usage, user or last use); libraries by name without content.
 *
 * @param templatesIncluded switch "Vorlagen"; off, {@code templates} is empty and no agent names
 *     one
 */
public record AgentDirectory(
    List<AgentEntry> agents, boolean templatesIncluded, List<TemplateEntry> templates) {

  /**
   * The responsible unit; {@code groupName} as the reader may see it.
   *
   * @param missing whether the responsibility is missing right now
   */
  public record Responsibility(String groupName, String function, boolean missing) {}

  /**
   * One agent.
   *
   * @param allReadableLibraries no library assigned, so it searches what the asker may read; {@code
   *     false} with empty {@code libraryNames} means every assigned library is gone
   * @param lockedSince {@code null} while the agent is not locked
   */
  public record AgentEntry(
      UUID id,
      String name,
      String description,
      String instruction,
      List<String> libraryNames,
      boolean allReadableLibraries,
      List<String> toolNames,
      AgentPlanStep planStep,
      AgentLimits limits,
      List<String> templateNames,
      int revision,
      boolean delivered,
      Responsibility responsibility,
      Instant lockedSince) {}

  /**
   * One document template.
   *
   * @param placeholderNames in the order they first appear in the file
   * @param lockedSince {@code null} while the template is not locked
   */
  public record TemplateEntry(
      UUID id,
      String name,
      String description,
      String fileName,
      List<String> placeholderNames,
      int revision,
      Responsibility responsibility,
      Instant lockedSince) {}
}
