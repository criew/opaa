package io.opaa.chat;

import java.util.List;
import java.util.UUID;

/**
 * What a person sees of an agent run at its answer (ADR-0070, Entscheidung 4, Bestand a), kept with
 * the answer's message and deleted with the chat.
 *
 * @param endState a limit shows as "nicht geprüft", never an error; ASK_USER and PLAN as such
 * @param agentId {@code null} in records kept before it was recorded; likewise {@code stamp}
 */
public record AgentRunRecord(
    UUID runId,
    EndState endState,
    List<Step> steps,
    UUID agentId,
    String agentName,
    AgentRunStamp stamp) {

  /** A record without the agent named. */
  public AgentRunRecord(UUID runId, EndState endState, List<Step> steps) {
    this(runId, endState, steps, null, null, null);
  }

  /** A record without a stamp. */
  public AgentRunRecord(
      UUID runId, EndState endState, List<Step> steps, UUID agentId, String agentName) {
    this(runId, endState, steps, agentId, agentName, null);
  }

  public AgentRunRecord {
    steps = steps == null ? List.of() : List.copyOf(steps);
  }

  /** How a run ended. */
  public enum EndState {
    COMPLETED,
    LIMIT_CALLS,
    LIMIT_DURATION,
    LIMIT_VOLUME,
    /** The agent asked the person back; the answer is the question, the run ended there. */
    ASK_USER,
    /**
     * The agent asks for confirmation of its plan; the answer is the plan, the run ended there and
     * the next question with the same agent works it off in a new run.
     */
    PLAN
  }

  /** The outcome of one step as the person reads it. */
  public enum StepStatus {
    DONE,
    EMPTY,
    ARGUMENT_IGNORED,
    INVALID_ARGUMENTS,
    UNKNOWN_TOOL,
    DENIED,
    LIMIT,
    ERROR
  }

  /**
   * One tool call.
   *
   * @param tool the tool's name, or {@code unknown} for one the model invented.
   * @param detail the step's subject in the person's words; {@code null} when the tool has none.
   * @param hits the number of passages found, {@code null} for a tool that finds none.
   */
  public record Step(String tool, String detail, Integer hits, StepStatus status) {}
}
