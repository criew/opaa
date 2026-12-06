package io.opaa.format.shared;

/**
 * A document crossed one of the configured parser ceilings ({@link ParserLimitProperties}).
 * Unchecked on purpose: it is raised from inside library callbacks (a PDFBox text stripper, the ODF
 * SAX handlers) that swallow or wrap checked exceptions, and {@code DocumentFormatRunner} maps it
 * to a parse failure like any other exception out of a format.
 */
public final class ParserLimitExceededException extends RuntimeException {

  public ParserLimitExceededException(String message) {
    super(message);
  }

  /**
   * Throws {@link #textCharacters} when {@code characters}, the text a reader has counted so far
   * for one document, exceed {@code maxTextCharacters}; {@code subject} names the format.
   */
  public static void requireTextCharactersWithin(
      long characters, long maxTextCharacters, String subject) {
    if (characters > maxTextCharacters) {
      throw textCharacters(subject, maxTextCharacters);
    }
  }

  public static ParserLimitExceededException textCharacters(
      String subject, long maxTextCharacters) {
    return new ParserLimitExceededException(
        subject + " exceeds the configured text character limit of " + maxTextCharacters);
  }
}
