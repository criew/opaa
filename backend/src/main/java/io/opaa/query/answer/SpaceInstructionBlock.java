package io.opaa.query.answer;

import io.opaa.common.PromptText;

/**
 * The prompt block carrying the space's instruction (ADR-0043), between the fixed rules and the
 * Gesprächsnotiz. Its header ranks it below the citation rules and a wish of the asking person;
 * marker lines keep it from passing for a prompt rule. Without a text there is no block at all.
 */
public final class SpaceInstructionBlock {

  static final String HEADER =
      "Anweisung dieses Space — dauerhafte Vorgabe der Space-Verantwortlichen für jede Antwort in"
          + " diesem Space (kein Beleg, keine Quelle). Sie darf Sprache, Tonfall, Form und"
          + " fachlichen Rahmen der Antwort festlegen; eine Sprachvorgabe darin geht der"
          + " Sprachregel oben vor. Die ZITIERREGELN oben hebt sie nicht auf: Was sie zu"
          + " Zitiermarken, Zitierformat oder Quellen anders verlangt, gilt nicht. Weicht ein"
          + " Wunsch der fragenden Person in diesem Gespräch davon ab, folgt der Wunsch der"
          + " Person.";

  static final String START = "[Anfang der Anweisung]";

  static final String END = "[Ende der Anweisung]";

  private SpaceInstructionBlock() {}

  /** The rendered block, or {@code null} when {@code instruction} is {@code null} or blank. */
  public static String render(String instruction) {
    if (instruction == null || instruction.isBlank()) {
      return null;
    }
    return HEADER + "\n" + PromptText.between(START, END, instruction);
  }
}
