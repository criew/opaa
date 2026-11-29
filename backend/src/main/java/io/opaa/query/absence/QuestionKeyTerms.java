package io.opaa.query.absence;

import io.opaa.indexing.chunk.FullTextIdentifiers;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The key terms of a question, read without a model: identifiers (such as {@code AB-08}, {@code §
 * 34}, uppercase names of six letters or more) and content words outside a fixed filler list. A
 * passage {@link #matches} with one identifier or, without any, at least two content words (all
 * when fewer); content words of five or more characters match by stem, everything else only as a
 * whole token. Identifiers also match through the lexemes of {@link FullTextIdentifiers}, the same
 * the search builds, so every spelling the search finds ({@code AB08}, {@code AB-08}, {@code AB
 * 08}) counts; an identifier only those lexemes see is added in the question's own spelling.
 *
 * @param lexemes the question's {@link FullTextIdentifiers} lexemes, without field names
 */
public record QuestionKeyTerms(List<String> identifiers, List<String> words, List<String> lexemes) {

  static final int MAX_IDENTIFIERS = 6;
  static final int MAX_WORDS = 8;

  /** Most whitespace-separated tokens a span spelling one lexeme may take ({@code §§ 34, 35}). */
  static final int MAX_SPAN_TOKENS = 4;

  private static final Pattern WHITESPACE = Pattern.compile("[\\s\\p{Z}]+");

  private static final Pattern TRAILING_PUNCTUATION = Pattern.compile("[?!.,;:)\"'»«]+$");

  /** Longest question read; a real question stays far below, a longer one is cut. */
  static final int MAX_QUESTION_CHARS = 4000;

  /**
   * A paragraph sign run with its number. Matched only from the first sign of a run and with
   * possessive quantifiers, so a long run of signs costs linear time, not quadratic.
   */
  private static final Pattern PARAGRAPH = Pattern.compile("(?<!§)§++[\\s\\p{Z}]*+(\\d++[a-z]?)");

  private static final Pattern TOKEN =
      Pattern.compile("[\\p{L}\\p{N}](?:[\\p{L}\\p{N}./-]*[\\p{L}\\p{N}])?");
  private static final Pattern NUMBER = Pattern.compile("\\p{N}{3,}");
  private static final Pattern NAME = Pattern.compile("\\p{Lu}{6,12}");
  private static final Pattern SHORT_ABBREVIATION = Pattern.compile("\\p{Lu}{2,5}");

  private static final Set<String> STOP_WORDS =
      Set.of(
          "welche",
          "welcher",
          "welches",
          "welchen",
          "welchem",
          "wieviel",
          "wieviele",
          "warum",
          "weshalb",
          "wieso",
          "werden",
          "wurde",
          "wurden",
          "würde",
          "würden",
          "worden",
          "können",
          "könnte",
          "könnten",
          "müssen",
          "müsste",
          "sollen",
          "sollte",
          "sollten",
          "dürfen",
          "darf",
          "haben",
          "hatte",
          "hätte",
          "einer",
          "eines",
          "einem",
          "einen",
          "diese",
          "dieser",
          "dieses",
          "diesen",
          "diesem",
          "keine",
          "keinen",
          "keiner",
          "nicht",
          "nichts",
          "geben",
          "gibt's",
          "steht",
          "stehen",
          "darin",
          "darüber",
          "hierzu",
          "dafür",
          "davon",
          "bitte",
          "sagen",
          "nennen",
          "nenne",
          "erkläre",
          "erklären",
          "beschreibe",
          "beschreiben",
          "zusammen",
          "zusammenfassung",
          "fasse",
          "informationen",
          "information",
          "angaben",
          "angabe",
          "quelle",
          "quellen",
          "dokument",
          "dokumente",
          "dokumenten",
          "unterlagen",
          "genau",
          "gerade",
          "eigentlich",
          "zwischen",
          "wobei",
          "sowie",
          "außerdem",
          "jemand",
          "etwas",
          "alles",
          "allen",
          "aller",
          "anderen",
          "andere",
          "anderer",
          "meine",
          "meinem",
          "meiner",
          "meinen",
          "unsere",
          "unserer",
          "unseren",
          "ihrer",
          "ihren",
          "deren",
          "dessen",
          "woher",
          "wohin",
          "womit",
          "wofür",
          "worauf",
          "wozu",
          "wodurch",
          "gilt",
          "gelten",
          "aktuell",
          "aktuelle",
          "aktuellen",
          "derzeit",
          "insgesamt",
          "jeweils",
          "konkret",
          "bezüglich",
          "hinsichtlich",
          "about",
          "which",
          "there",
          "their",
          "would",
          "could",
          "should",
          "where",
          "these",
          "those",
          "other",
          "please",
          "documents",
          "sources",
          "explain",
          "describe",
          "being",
          "after",
          "before",
          "between",
          "whose");

  /** Short function words that an all-caps spelling must not turn into an abbreviation. */
  private static final Set<String> SHORT_FUNCTION_WORDS =
      Set.of(
          "wie", "was", "wer", "wo", "wem", "wen", "wann", "ist", "sind", "gilt", "hat", "kann",
          "muss", "darf", "die", "der", "das", "den", "dem", "des", "ein", "eine", "einen", "einem",
          "einer", "für", "nach", "mit", "von", "vom", "bei", "beim", "und", "oder", "im", "in",
          "zu", "zum", "zur", "an", "am", "auf", "aus", "um", "es", "ich", "wir", "sie", "er",
          "man", "nicht", "kein", "the", "what", "who", "how", "is", "are", "does", "for", "of",
          "to", "and", "or", "on", "at", "by", "with");

  /** The key terms of {@code question}; empty lists for a question without any. */
  public static QuestionKeyTerms of(String question) {
    if (question == null || question.isBlank()) {
      return new QuestionKeyTerms(List.of(), List.of(), List.of());
    }
    if (question.length() > MAX_QUESTION_CHARS) {
      question = question.substring(0, MAX_QUESTION_CHARS);
    }
    Set<String> identifiers = new LinkedHashSet<>();
    Set<String> words = new LinkedHashSet<>();
    Matcher paragraph = PARAGRAPH.matcher(question);
    while (paragraph.find()) {
      identifiers.add("§ " + paragraph.group(1));
    }
    boolean allCaps = question.codePoints().noneMatch(cp -> Character.isLowerCase(cp) && cp != 'ß');
    Matcher token = TOKEN.matcher(PARAGRAPH.matcher(question).replaceAll(" "));
    while (token.find()) {
      String value = token.group();
      boolean digitless = value.codePoints().noneMatch(Character::isDigit);
      String lower = value.toLowerCase(Locale.ROOT);
      if (digitless
          && (STOP_WORDS.contains(lower) || allCaps && SHORT_FUNCTION_WORDS.contains(lower))) {
        continue;
      }
      if (allCaps && digitless) {
        value = lower;
      }
      if (isIdentifier(value)) {
        identifiers.add(value);
      } else if (SHORT_ABBREVIATION.matcher(value).matches()) {
        if (!SHORT_FUNCTION_WORDS.contains(lower)) {
          words.add(lower);
        }
      } else if (NUMBER.matcher(value).matches()) {
        words.add(value);
      } else if (value.codePoints().allMatch(Character::isLetter) && value.length() >= 5) {
        words.add(lower);
      }
    }
    List<String> lexemes = structuralLexemes(question);
    addSpansOfUnseenLexemes(question, lexemes, identifiers);
    return new QuestionKeyTerms(
        identifiers.stream().limit(MAX_IDENTIFIERS).toList(),
        words.stream().limit(MAX_WORDS).toList(),
        lexemes);
  }

  /** The lexemes of {@code text} that name a reference, file number, address or code. */
  private static List<String> structuralLexemes(String text) {
    return FullTextIdentifiers.extract(text).stream()
        .filter(lexeme -> !FullTextIdentifiers.isFieldName(lexeme))
        .toList();
  }

  /**
   * Adds, for every lexeme of the question that none of {@code identifiers} spells, the shortest
   * run of the question's tokens that does, so the recheck search finds it as well.
   */
  private static void addSpansOfUnseenLexemes(
      String question, List<String> lexemes, Set<String> identifiers) {
    Set<String> covered = new HashSet<>(FullTextIdentifiers.extract(String.join(" ", identifiers)));
    if (covered.containsAll(lexemes)) {
      return;
    }
    String[] tokens = WHITESPACE.split(question.strip());
    for (String lexeme : lexemes) {
      if (covered.contains(lexeme)) {
        continue;
      }
      String span = spanOf(tokens, lexeme);
      if (span != null) {
        identifiers.add(span);
        covered.addAll(FullTextIdentifiers.extract(span));
      }
    }
  }

  private static String spanOf(String[] tokens, String lexeme) {
    for (int length = 1; length <= MAX_SPAN_TOKENS; length++) {
      for (int start = 0; start + length <= tokens.length; start++) {
        String span =
            TRAILING_PUNCTUATION
                .matcher(String.join(" ", List.of(tokens).subList(start, start + length)))
                .replaceAll("");
        if (FullTextIdentifiers.extract(span).contains(lexeme)) {
          return span;
        }
      }
    }
    return null;
  }

  /** Whether the question carries nothing to search for. */
  public boolean isEmpty() {
    return identifiers.isEmpty() && words.isEmpty() && lexemes.isEmpty();
  }

  /** The key terms as one search query, identifiers first. */
  public String searchQuery() {
    List<String> terms = new ArrayList<>(identifiers);
    terms.addAll(words);
    return String.join(" ", terms);
  }

  /** Whether {@code text} carries the key terms as described on the type. */
  public boolean matches(String text) {
    if (text == null || text.isBlank() || isEmpty()) {
      return false;
    }
    String normalized = normalize(text);
    if (!identifiers.isEmpty() || !lexemes.isEmpty()) {
      return namesAnIdentifier(text, normalized);
    }
    long found = words.stream().filter(word -> containsWord(normalized, word)).count();
    return found >= Math.min(2, words.size());
  }

  /** Whether {@code sentence} names any of the key terms at all: one identifier or one word. */
  public boolean mentionedIn(String sentence) {
    if (sentence == null || sentence.isBlank() || isEmpty()) {
      return false;
    }
    String normalized = normalize(sentence);
    return namesAnIdentifier(sentence, normalized)
        || words.stream().anyMatch(word -> containsWord(normalized, word));
  }

  private boolean namesAnIdentifier(String text, String normalized) {
    if (identifiers.stream()
        .anyMatch(identifier -> containsToken(normalized, normalize(identifier)))) {
      return true;
    }
    if (lexemes.isEmpty()) {
      return false;
    }
    Set<String> found = new HashSet<>(FullTextIdentifiers.extract(text));
    return lexemes.stream().anyMatch(found::contains);
  }

  private static boolean isIdentifier(String token) {
    boolean digit = token.codePoints().anyMatch(Character::isDigit);
    boolean letter = token.codePoints().anyMatch(Character::isLetter);
    boolean separator =
        token.indexOf('-') >= 0 || token.indexOf('.') >= 0 || token.indexOf('/') >= 0;
    if (digit && (letter || separator)) {
      return true;
    }
    return NAME.matcher(token).matches();
  }

  private static String normalize(String text) {
    return text.toLowerCase(Locale.ROOT)
        .replaceAll("(?<!§)§++[\\s\\p{Z}]*+", "§ ")
        .replaceAll("[\\s\\p{Z}]+", " ");
  }

  private static boolean containsToken(String text, String token) {
    return Pattern.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(token) + "(?![\\p{L}\\p{N}])")
        .matcher(text)
        .find();
  }

  private static boolean containsWord(String text, String word) {
    if (word.length() < 5) {
      return containsToken(text, word);
    }
    String stem = word.substring(0, Math.max(Math.min(5, word.length()), word.length() - 3));
    return Pattern.compile("(?<![\\p{L}\\p{N}])" + Pattern.quote(stem)).matcher(text).find();
  }
}
