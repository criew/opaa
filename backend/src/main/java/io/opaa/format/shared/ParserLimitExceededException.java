package io.opaa.format.shared;

/**
 * A document crossed one of the configured parser ceilings ({@link ParserLimitProperties}).
 * Unchecked on purpose: it is raised from inside library callbacks (a PDFBox text stripper, the ODF
 * SAX handlers) that swallow or wrap checked exceptions, and {@code DocumentFormatRunner} maps it
 * to a parse failure like any other exception out of a format.
 */
public final class ParserLimitExceededException extends RuntimeException {

  private static final String TEXT_CHARACTER = "text character";

  public ParserLimitExceededException(String message) {
    super(message);
  }

  /**
   * Throws when {@code count}, what a reader has counted so far for one document, exceeds {@code
   * max}; the message names {@code subject} (the format) and {@code limit} (what is counted, e.g.
   * "row"), so every parser ceiling reads the same.
   */
  public static void requireWithin(long count, long max, String subject, String limit) {
    if (count > max) {
      throw exceeded(subject, limit, max);
    }
  }

  /** {@link #requireWithin} for the text character limit. */
  public static void requireTextCharactersWithin(
      long characters, long maxTextCharacters, String subject) {
    requireWithin(characters, maxTextCharacters, subject, TEXT_CHARACTER);
  }

  public static ParserLimitExceededException textCharacters(
      String subject, long maxTextCharacters) {
    return exceeded(subject, TEXT_CHARACTER, maxTextCharacters);
  }

  private static ParserLimitExceededException exceeded(String subject, String limit, long max) {
    return new ParserLimitExceededException(
        subject + " exceeds the configured " + limit + " limit of " + max);
  }
}
