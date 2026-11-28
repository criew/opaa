package io.opaa.retrieval.search;

import io.opaa.api.types.RetrievalStageName;
import io.opaa.retrieval.ConversationNoteBlock;
import io.opaa.retrieval.QueryProperties;
import io.opaa.retrieval.RetrievalContext;
import io.opaa.retrieval.RetrievalNote;
import io.opaa.retrieval.RetrievalStage;
import io.opaa.retrieval.RetrievalState;
import io.opaa.retrieval.StageExplanation;
import io.opaa.retrieval.StageOutcome;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.MessageType;
import org.springframework.stereotype.Component;

/**
 * The {@link RetrievalStageName#SUB_QUERY_DECOMPOSITION} stage: 1 to {@link
 * QueryProperties#maxSubQueries} queries from {@link QueryDecompositionService#decompose}, else (or
 * when disabled) the single {@link #buildSearchQuery}. "Nothing to search" is searched anyway with
 * {@link RetrievalState#searchNeeded()} {@code = false}. Cuts the window to {@link
 * QueryProperties#searchWindowTurns} here for every entry point (ADR-0031).
 */
@Component
public class SubQueryDecompositionStage implements RetrievalStage {

  private static final Logger log = LoggerFactory.getLogger(SubQueryDecompositionStage.class);

  /** A turn is a question and its answer - the unit the search window is measured in. */
  private static final int MESSAGES_PER_TURN = 2;

  private final QueryDecompositionService queryDecompositionService;

  public SubQueryDecompositionStage(QueryDecompositionService queryDecompositionService) {
    this.queryDecompositionService = queryDecompositionService;
  }

  @Override
  public RetrievalStageName name() {
    return RetrievalStageName.SUB_QUERY_DECOMPOSITION;
  }

  @Override
  public StageOutcome apply(RetrievalContext context, RetrievalState state) {
    QueryProperties properties = context.queryProperties();
    List<Message> searchWindow =
        searchWindow(context.conversationHistory(), properties.searchWindowTurns());
    Optional<List<String>> decomposition =
        properties.queryDecompositionEnabled()
            ? queryDecompositionService.decompose(
                decompositionContext(context, searchWindow), properties.maxSubQueries())
            : Optional.empty();
    boolean searchNeeded = decomposition.map(queries -> !queries.isEmpty()).orElse(true);
    boolean decomposed = decomposition.isPresent() && searchNeeded;
    List<String> searchQueries =
        decomposed
            ? decomposition.get()
            : List.of(buildSearchQuery(context.question(), searchWindow));

    List<String> notes = new ArrayList<>();
    if (!searchNeeded) {
      notes.add(RetrievalNote.DECOMPOSITION_NO_SEARCH.format());
    } else if (decomposed) {
      notes.add(
          RetrievalNote.DECOMPOSITION_PRODUCED.format(
              searchQueries.size(), searchQueries.size() == 1 ? "sub-query" : "sub-queries"));
    } else if (properties.queryDecompositionEnabled()) {
      notes.add(RetrievalNote.DECOMPOSITION_FAILED.format());
    } else {
      notes.add(RetrievalNote.DECOMPOSITION_DISABLED.format());
    }
    searchQueries.forEach(query -> notes.add(RetrievalNote.SEARCH_QUERY.format(query)));

    RetrievalState next = state.withSearchQueries(searchQueries);
    return new StageOutcome(
        searchNeeded ? next : next.withoutSearchNeed(),
        StageExplanation.executed(name(), 0, 0, List.of(), notes));
  }

  /**
   * The decomposition's context: question, search window and, with {@code RAHMEN} points, the
   * Gesprächsnotiz block, always via {@link DecompositionContext#withContextBlock} so its points
   * enter the safety belt's anchor space, never via the instruction of {@link
   * DecompositionContext#systemText}.
   */
  private static DecompositionContext decompositionContext(
      RetrievalContext context, List<Message> searchWindow) {
    DecompositionContext decompositionContext =
        DecompositionContext.of(context.question(), searchWindow);
    ConversationNoteBlock noteBlock = ConversationNoteBlock.render(context.conversationNote());
    return noteBlock == null
        ? decompositionContext
        : decompositionContext.withContextBlock(noteBlock.modelText(), noteBlock.anchorTexts());
  }

  /**
   * The most recent {@code turns} turns of {@code conversationWindow}, a turn being a question and
   * its answer. {@code turns = 0} yields an empty window: the decomposition then sees the question
   * alone.
   */
  static List<Message> searchWindow(List<Message> conversationWindow, int turns) {
    int messages = turns * MESSAGES_PER_TURN;
    if (messages <= 0) {
      return List.of();
    }
    return conversationWindow.size() <= messages
        ? conversationWindow
        : List.copyOf(
            conversationWindow.subList(
                conversationWindow.size() - messages, conversationWindow.size()));
  }

  /**
   * The fallback search query: the plain {@code question}, or - when the search window holds a
   * preceding turn - the <b>last</b> user message of that window prepended to it. The last one, not
   * the first: after a topic change the oldest question in the window is the one the current
   * question is least likely to continue.
   */
  static String buildSearchQuery(String question, List<Message> searchWindow) {
    String lastUserMessage = null;
    for (Message message : searchWindow) {
      if (message.getMessageType() == MessageType.USER) {
        lastUserMessage = message.getText();
      }
    }

    if (lastUserMessage == null) {
      return question;
    }

    log.debug(
        "Enriching search query with conversation context: '{}' -> '{} {}'",
        question,
        lastUserMessage,
        question);
    return lastUserMessage + " " + question;
  }
}
