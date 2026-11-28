package io.opaa.retrieval;

import java.util.List;

/**
 * The Gesprächsnotiz block of a system prompt (ADR-0031): decomposition gets the {@code RAHMEN}
 * points, the answer all; the header denies the block the status of a source. {@link #render(List)}
 * yields {@link #modelText()} and {@link #anchorTexts()} (the points without the header, which must
 * stay out of the safety belt's anchor space) together. No points, no block.
 */
public record ConversationNoteBlock(String modelText, List<String> anchorTexts) {

  public ConversationNoteBlock {
    anchorTexts = List.copyOf(anchorTexts);
  }

  static final String HEADER =
      "Gesprächsnotiz — Angaben der fragenden Person aus diesem Gespräch (kein Beleg, keine"
          + " Quelle):";

  /** The rendered block, or {@code null} when {@code points} is empty. */
  public static ConversationNoteBlock render(List<String> points) {
    if (points.isEmpty()) {
      return null;
    }
    StringBuilder modelText = new StringBuilder(HEADER);
    points.forEach(point -> modelText.append("\n- ").append(point));
    return new ConversationNoteBlock(modelText.toString(), points);
  }
}
