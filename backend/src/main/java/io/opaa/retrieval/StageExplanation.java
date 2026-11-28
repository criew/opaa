package io.opaa.retrieval;

import io.opaa.api.types.RetrievalStageName;
import java.util.List;

/**
 * One stage's mandatory account of what it did. Counts are list entries across all lists in flight,
 * not distinct chunks. {@code verdicts} is empty for a stage that did not run and for {@link
 * RetrievalStageName#SEARCH_SCOPE}. {@code durationMs} is stamped by {@link RetrievalPipeline} for
 * every called stage (also {@link StageStatus#UNAVAILABLE}), {@code null} if disabled or not
 * reached.
 */
public record StageExplanation(
    RetrievalStageName stage,
    StageStatus status,
    int incomingCount,
    int outgoingCount,
    List<CandidateVerdict> verdicts,
    List<String> notes,
    Long durationMs) {

  public StageExplanation {
    verdicts = List.copyOf(verdicts);
    notes = List.copyOf(notes);
  }

  /** This explanation with the measured duration - the pipeline's stamp after the stage call. */
  StageExplanation withDurationMs(long measuredMs) {
    return new StageExplanation(
        stage, status, incomingCount, outgoingCount, verdicts, notes, measuredMs);
  }

  /** A stage that ran, with its verdicts and notes. */
  public static StageExplanation executed(
      RetrievalStageName stage,
      int incomingCount,
      int outgoingCount,
      List<CandidateVerdict> verdicts,
      List<String> notes) {
    return new StageExplanation(
        stage, StageStatus.EXECUTED, incomingCount, outgoingCount, verdicts, notes, null);
  }

  /**
   * A stage that did not run - switched off, or reached after the run halted. It still appears in
   * the protocol, with its input passed through unchanged as its output: a stage silently missing
   * from the protocol is the failure mode this whole record exists to make impossible.
   */
  static StageExplanation notRun(RetrievalStageName stage, StageStatus status, int candidateCount) {
    return notRun(stage, status, candidateCount, candidateCount, status.note());
  }

  /**
   * A stage that did not do its work but still had to hand something on - with its own note instead
   * of the status's generic one, and with an outgoing count that may differ from the incoming one:
   * {@code RerankStage} restores the {@code top-k} cap even when it could not rerank, and a
   * protocol claiming it passed everything through would misstate the selection.
   */
  public static StageExplanation notRun(
      RetrievalStageName stage,
      StageStatus status,
      int incomingCount,
      int outgoingCount,
      String note) {
    return new StageExplanation(
        stage, status, incomingCount, outgoingCount, List.of(), List.of(note), null);
  }
}
