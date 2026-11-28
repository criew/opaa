package io.opaa.query;

import io.opaa.chat.SearchedLibraryRef;
import io.opaa.llm.AnswerCompleteness;
import java.util.List;

/**
 * The per-turn metadata of one answer. At most one of the four flags is set: why the turn searched
 * nothing, if it did not.
 *
 * @param noKnowledgeAssignedToSpace no library associated (another's private one does not count)
 * @param searchedLibraries the libraries actually searched, {@code null} without a resolved scope
 */
public record QueryOutcome(
    String model,
    int tokenCount,
    long durationMs,
    boolean answeredWithoutKnowledge,
    boolean noKnowledgeAssignedToSpace,
    boolean noKnowledgeAvailableInSpace,
    boolean noSpaceContext,
    List<SearchedLibraryRef> searchedLibraries,
    AnswerCompleteness answerCompleteness) {}
