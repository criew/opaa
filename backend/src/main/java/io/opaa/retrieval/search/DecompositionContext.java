package io.opaa.retrieval.search;

import io.opaa.common.PromptText;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.MessageType;
import org.springframework.ai.chat.messages.UserMessage;

/**
 * What one decomposition call hands the model besides its instruction (ADR-0031). {@link
 * #withContextBlock(String, List)} adds a block to model text and anchor space in one step; {@link
 * #contextTexts()} (the belt's anchor space) is always a subset of the model text, without
 * headings. {@link #promptMessages()} renders window and question as one labelled user message;
 * {@link PromptText} keeps labels from being forged.
 */
public record DecompositionContext(
    String question, List<Message> searchWindow, List<ContextBlock> contextBlocks) {

  /**
   * One rendered block: {@code modelText} for the system prompt, {@code anchorTexts} for the safety
   * belt (see {@code io.opaa.retrieval.ConversationNoteBlock}). Every anchor text must occur
   * verbatim in {@code modelText}; this is checked.
   */
  public record ContextBlock(String modelText, List<String> anchorTexts) {
    public ContextBlock {
      anchorTexts = List.copyOf(anchorTexts);
      for (String anchorText : anchorTexts) {
        if (!modelText.contains(anchorText)) {
          throw new IllegalArgumentException(
              "anchor text is not part of the rendered block: " + anchorText);
        }
      }
    }
  }

  static final String WINDOW_LABEL = "Bisheriger Gesprächsverlauf:";

  static final String USER_LABEL = "Nutzer: ";

  static final String ASSISTANT_LABEL = "Assistent: ";

  static final String QUESTION_LABEL = "Aktuelle Nutzerfrage: ";

  /**
   * A label of {@link #promptMessages()} at the start of a line, with any space and either colon.
   * The spaces stay within the line, so a run of blank lines is read once, not once per line.
   */
  private static final Pattern LABEL_AT_LINE_START =
      Pattern.compile(
          "(?im)^[\\t\\p{Zs}]*(?:Bisheriger Gesprächsverlauf|Aktuelle Nutzerfrage|Nutzer|Assistent)"
              + "[\\t\\p{Zs}]*[:\\uFF1A]",
          Pattern.UNICODE_CASE);

  public DecompositionContext {
    searchWindow = List.copyOf(searchWindow);
    contextBlocks = List.copyOf(contextBlocks);
  }

  /** A context of question and search window, without any rendered block. */
  public static DecompositionContext of(String question, List<Message> searchWindow) {
    return new DecompositionContext(question, searchWindow, List.of());
  }

  /**
   * This context with one more rendered block appended.
   *
   * @param modelText the block as the system prompt carries it, heading included
   * @param anchorTexts the material of that block, without its heading
   */
  public DecompositionContext withContextBlock(String modelText, List<String> anchorTexts) {
    List<ContextBlock> blocks = new ArrayList<>(contextBlocks);
    blocks.add(new ContextBlock(modelText, anchorTexts));
    return new DecompositionContext(question, searchWindow, blocks);
  }

  /**
   * The chat messages of the call: exactly one user message carrying the labelled search window, if
   * any, followed by the labelled question - see this record's Javadoc on why not one message per
   * turn.
   */
  public List<Message> promptMessages() {
    String labelledQuestion = QUESTION_LABEL + material(question);
    if (searchWindow.isEmpty()) {
      return List.of(new UserMessage(labelledQuestion));
    }
    String window =
        searchWindow.stream()
            .map(message -> labelOf(message) + material(message.getText()))
            .collect(Collectors.joining("\n\n"));
    return List.of(new UserMessage(WINDOW_LABEL + "\n" + window + "\n\n" + labelledQuestion));
  }

  /** Text of the window or the question as the model sees it; the anchor space uses the same. */
  private static String material(String text) {
    return text == null ? "" : PromptText.clean(text, List.of(LABEL_AT_LINE_START));
  }

  private static String labelOf(Message message) {
    return message.getMessageType() == MessageType.ASSISTANT ? ASSISTANT_LABEL : USER_LABEL;
  }

  /** {@code instruction} followed by the rendered context blocks, if any. */
  public String systemText(String instruction) {
    if (contextBlocks.isEmpty()) {
      return instruction;
    }
    StringBuilder text = new StringBuilder(instruction);
    contextBlocks.forEach(block -> text.append("\n").append(block.modelText()));
    return text.toString();
  }

  /**
   * The anchor space of the safety belt, in rendering order: the texts of the search window, the
   * question, and the material of the blocks {@link #systemText(String)} appends - and nothing
   * else. Neither the instruction, nor the labels of {@link #promptMessages()}, nor a block's own
   * heading is context; anchoring a sub-query against the prompt's own German wording would relate
   * every output to it.
   */
  public List<String> contextTexts() {
    List<String> texts = new ArrayList<>(searchWindow.size() + contextBlocks.size() + 1);
    searchWindow.forEach(message -> texts.add(material(message.getText())));
    texts.add(material(question));
    contextBlocks.forEach(block -> texts.addAll(block.anchorTexts()));
    return List.copyOf(texts);
  }
}
