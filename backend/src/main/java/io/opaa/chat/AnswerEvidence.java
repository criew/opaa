package io.opaa.chat;

import io.opaa.api.types.EvidenceLevel;
import java.util.List;

/**
 * Domain counterpart of the generated {@code AnswerEvidence}, the Belegstand of one answer,
 * persisted as JSON on {@link ChatMessage} so a stored answer keeps the level it was assessed with.
 *
 * @param confirmedPassages distinct document/chunk pairs cited by a confirmed citation
 * @param uncoveredSubQueries sub-queries no confirmed citation stems from, in search order
 */
public record AnswerEvidence(
    EvidenceLevel level,
    int confirmedPassages,
    int confirmedDocuments,
    int unconfirmedCitations,
    List<String> uncoveredSubQueries,
    boolean truncated,
    boolean knowledgeSearched,
    boolean passagesFound) {

  public AnswerEvidence {
    uncoveredSubQueries =
        uncoveredSubQueries == null ? List.of() : List.copyOf(uncoveredSubQueries);
  }
}
