package io.opaa.indexing.chunk;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.entry;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The curated pattern list of the identifier protection (ADR-0065, Entscheidung 2). The
 * load-bearing property this class pins is that two neighbouring identifiers never collapse into
 * one lexeme - "§ 34" and "§ 35" are the specification's own example, and a chain that loses that
 * distinction makes the whole lexical path worthless for its main purpose.
 */
class FullTextIdentifiersTest {

  @Test
  void paragraphReferencesStayDistinguishable() {
    List<String> outerArea =
        FullTextIdentifiers.extract("Vorhaben im Außenbereich nach § 35 BauGB");
    List<String> innerArea =
        FullTextIdentifiers.extract("Vorhaben im Innenbereich nach § 34 BauGB");

    assertThat(outerArea).isNotEmpty();
    assertThat(innerArea).isNotEmpty();
    assertThat(outerArea).doesNotContainAnyElementsOf(innerArea);
  }

  /**
   * The bare form is always emitted next to the specific one: a question naming only "§ 35" must
   * still reach a chunk that writes "§ 35 BauGB", and vice versa.
   */
  @Test
  void aParagraphWithALawAbbreviationAlsoYieldsItsBareForm() {
    assertThat(FullTextIdentifiers.extract("§ 35 BauGB")).contains("xpar35", "xpar35baugb");
    assertThat(FullTextIdentifiers.extract("§ 35")).containsExactly("xpar35");
  }

  @Test
  void anAbsatzNarrowsTheLexemeWithoutLosingTheBaseParagraph() {
    assertThat(FullTextIdentifiers.extract("§ 3 Abs. 2 VGS"))
        .containsExactlyInAnyOrderElementsOf(
            List.of("xpar3", "xpar3abs2", "xpar3vgs", "xpar3abs2vgs"));
  }

  @Test
  void paragraphSpellingVariantsProduceTheSameLexeme() {
    assertThat(FullTextIdentifiers.extract("§34")).containsExactly("xpar34");
    assertThat(FullTextIdentifiers.extract("§§ 34")).containsExactly("xpar34");
    assertThat(FullTextIdentifiers.extract("§ 34a")).containsExactly("xpar34a");
  }

  /**
   * A capitalized ordinary word after a paragraph is not a law abbreviation - otherwise every
   * sentence continuing after the reference would produce a lexeme nobody ever searches for.
   */
  @Test
  void anOrdinaryCapitalizedWordIsNotReadAsALawAbbreviation() {
    assertThat(FullTextIdentifiers.extract("§ 3 Satzung")).containsExactly("xpar3");
  }

  @Test
  void courtStyleFileNumbersSurviveAsOneLexeme() {
    assertThat(FullTextIdentifiers.extract("Urteil im Verfahren 4 K 1023/24.NW"))
        .containsExactly("xakz4k102324nw");
    assertThat(FullTextIdentifiers.extract("Verfahren 4 K 1024/24.NW"))
        .doesNotContain("xakz4k102324nw");
  }

  @Test
  void keywordLedFileNumbersAndOrdinanceNumbersAreRecognized() {
    assertThat(FullTextIdentifiers.extract("Az. 12/2024")).contains("xakz122024");
    assertThat(FullTextIdentifiers.extract("Drucksache 19/1234")).contains("xnr191234");
    assertThat(FullTextIdentifiers.extract("Erlass Nr. 12/2024")).contains("xnr122024");
  }

  /**
   * The property the whole mechanism depends on: a document writes the file number behind a
   * keyword, a person asks for it bare. A pattern that needs the keyword fires on one side only,
   * and the protection then silently does nothing at all - which is exactly what happened to eight
   * of the ten {@code exact_identifier} golden cases before this test existed.
   */
  @Test
  void theSameFileNumberYieldsTheSameLexemeInAChunkAndInAQuestion() {
    for (String identifier : List.of("BAU-DA-2/2024", "SOZ-DA-1/2023", "KAE-07", "BUE-08")) {
      List<String> asWrittenInADocument =
          FullTextIdentifiers.extract(
              "Diese Dienstanweisung trägt das Aktenzeichen " + identifier + ".");
      List<String> asAskedInAQuestion =
          FullTextIdentifiers.extract("Was regelt die Dienstanweisung " + identifier + "?");

      assertThat(asAskedInAQuestion)
          .as("question form of %s", identifier)
          .isNotEmpty()
          .containsAnyElementsOf(asWrittenInADocument);
    }
  }

  @Test
  void keywordFreeAdministrativeFileNumbersAreRecognized() {
    assertThat(FullTextIdentifiers.extract("Was regelt die Dienstanweisung BAU-DA-2/2024?"))
        .containsExactly("xakzbauda22024");
    // also a letter-digit code, so KAE07 and KAE 07 reach it as well
    assertThat(FullTextIdentifiers.extract("Wofür wird Formular KAE-07 verwendet?"))
        .containsExactly("xakzkae07", "xkzkae07");
  }

  /** Two administrative file numbers differing in one component must not share a lexeme. */
  @Test
  void neighbouringAdministrativeFileNumbersStayApart() {
    assertThat(FullTextIdentifiers.extract("Dienstanweisung SOZ-DA-1/2023"))
        .doesNotContainAnyElementsOf(FullTextIdentifiers.extract("Dienstanweisung SOZ-DA-1/2024"));
    assertThat(FullTextIdentifiers.extract("Formular KAE-07"))
        .doesNotContainAnyElementsOf(FullTextIdentifiers.extract("Formular KAE-08"));
  }

  /**
   * A keyword followed by ordinary prose is not an identifier. Without this guard "Aktenzeichen der
   * Satzung" produces the lexeme {@code xakzder}, which then sits at weight {@code A} on every
   * prose chunk carrying the same phrase - noise at the top of the ranking, produced by the
   * mechanism meant to sharpen it.
   */
  @Test
  void aKeywordFollowedByProseProducesNoLexeme() {
    assertThat(FullTextIdentifiers.extract("Aktenzeichen der Satzung")).isEmpty();
    assertThat(FullTextIdentifiers.extract("Das Aktenzeichen ist unbekannt.")).isEmpty();
  }

  /** {@code Azubi} is a word, not an {@code Az} with something behind it. */
  @Test
  void aWordBeginningWithTheKeywordIsNotAKeyword() {
    assertThat(FullTextIdentifiers.extract("Azubi")).isEmpty();
    assertThat(FullTextIdentifiers.extract("Die Azubine im Amt")).isEmpty();
  }

  /**
   * An uppercase abbreviation without a digit is a word, not a file number. Its parts of five or
   * more uppercase letters are field-name lexemes, nothing more.
   */
  @Test
  void hyphenatedUppercaseAbbreviationsWithoutADigitProduceNoFileNumber() {
    assertThat(FullTextIdentifiers.extract("Die EU-DSGVO gilt.")).containsExactly("xflddsgvo");
    assertThat(FullTextIdentifiers.extract("IT-SICHERHEIT")).containsExactly("xfldsicherheit");
    assertThat(FullTextIdentifiers.extract("Die EU-DSGVO und IT-SICHERHEIT"))
        .noneMatch(lexeme -> lexeme.startsWith("xakz"));
  }

  @Test
  void upperSnakeCaseFieldNamesSurviveAsOneLexeme() {
    assertThat(FullTextIdentifiers.extract("Das Feld BELEG_NR ist Pflicht."))
        .containsExactly("xfldbelegnr");
    assertThat(FullTextIdentifiers.extract("UST_SCHLUESSEL und Z_KASSE_ID"))
        .containsExactly("xfldustschluessel", "xfldzkasseid");
  }

  @Test
  void camelCaseFieldNamesSurviveAsOneLexeme() {
    assertThat(FullTextIdentifiers.extract("Der Block ZahlungsDatenKV folgt."))
        .containsExactly("xfldzahlungsdatenkv");
    assertThat(FullTextIdentifiers.extract("Element MessageRefId"))
        .containsExactly("xfldmessagerefid");
  }

  /** No exception list: acronyms of five or more letters are field-name lexemes as well. */
  @Test
  void uppercaseWordsOfFiveOrMoreLettersSurviveAsOneLexeme() {
    assertThat(FullTextIdentifiers.extract("Die Felder VORORT und INHAUS"))
        .containsExactly("xfldvorort", "xfldinhaus");
    assertThat(FullTextIdentifiers.extract("Übermittlung über ELSTER an KONSENS"))
        .containsExactly("xfldelster", "xfldkonsens");
  }

  /**
   * The query path weighs only pure word forms by frequency. {@code all} is exactly what the write
   * path stores, so both sides keep building the same lexemes; snake-case, camel-case and the other
   * identifier kinds never count as word forms.
   */
  @Test
  void analyzeMarksOnlyUppercaseWordsAsWordFormsAndKeepsTheWritePathsLexemes() {
    String text = "ELSTER meldet BELEG_NR und ZahlungsDatenKV nach § 35 BauGB, Prüfung PRÜFUNG.";

    FullTextIdentifiers.Lexemes lexemes = FullTextIdentifiers.analyze(text);

    assertThat(lexemes.all()).isEqualTo(FullTextIdentifiers.extract(text));
    assertThat(lexemes.wordForms())
        .containsExactly(entry("xfldelster", "ELSTER"), entry("xfldpruefung", "PRÜFUNG"));
  }

  /** A lexeme the text also yields from a structural shape is no word form. */
  @Test
  void aLexemeAlsoBuiltFromASnakeCaseNameIsNoWordForm() {
    assertThat(FullTextIdentifiers.analyze("BELEGNR und BELEG_NR").wordForms()).isEmpty();
    assertThat(FullTextIdentifiers.analyze("BELEG_NR und BELEGNR").wordForms()).isEmpty();
  }

  @Test
  void uppercaseWordsBelowFiveLettersProduceNoLexeme() {
    assertThat(FullTextIdentifiers.extract("Das BGB und die AO, KFZ und die ABGB")).isEmpty();
  }

  /** The umlaut is transliterated, not dropped, so both spellings meet on one lexeme. */
  @Test
  void umlautsInFieldNamesAreTransliterated() {
    assertThat(FullTextIdentifiers.extract("PRÜFUNG")).containsExactly("xfldpruefung");
    assertThat(FullTextIdentifiers.extract("PRUEFUNG")).containsExactly("xfldpruefung");
  }

  @Test
  void theSameFieldNameYieldsTheSameLexemeInAChunkAndInAQuestion() {
    for (String fieldName : List.of("VORORT", "BELEG_NR", "ZahlungsDatenKV")) {
      assertThat(FullTextIdentifiers.extract("Was bedeutet das Feld " + fieldName + "?"))
          .as("question form of %s", fieldName)
          .isNotEmpty()
          .containsExactlyElementsOf(
              FullTextIdentifiers.extract("| " + fieldName + " | Pflichtfeld | Länge 8 |"));
    }
  }

  /**
   * Ordinary prose stays free of field-name lexemes: a capitalized noun at the start of a sentence
   * has no lowercase-uppercase transition, and lowercase words never qualify.
   */
  @Test
  void ordinaryNounsAndSentenceStartsProduceNoFieldName() {
    assertThat(
            FullTextIdentifiers.extract(
                "Antrag auf Gebührenbefreiung. Satzung der Stadt. Die Bearbeitung dauert lange."))
        .isEmpty();
    assertThat(FullTextIdentifiers.extract("feld_name und beleg_nr")).isEmpty();
  }

  /**
   * A law abbreviation read as part of a paragraph reference yields no field-name lexeme: a shared
   * {@code xfldbaugb} would put every BauGB section next to the asked paragraph at weight A. Named
   * on its own, the same abbreviation is a field-name lexeme like any other.
   */
  @Test
  void aLawAbbreviationInsideAParagraphReferenceYieldsNoFieldName() {
    assertThat(FullTextIdentifiers.extract("§ 35 BauGB")).containsExactly("xpar35", "xpar35baugb");
    assertThat(FullTextIdentifiers.extract("§§ 34, 35 BauGB")).noneMatch(l -> l.startsWith("xfld"));
    assertThat(FullTextIdentifiers.extract("Das BauGB gilt, auch nach § 35 BauGB."))
        .containsExactly("xpar35", "xpar35baugb", "xfldbaugb");
  }

  /**
   * Absatz, Satz, Nummer, Halbsatz and Buchstabe parts between paragraph and law keep the law part
   * of the reference; the paragraph lexemes stay exactly those the reference yielded before.
   */
  @Test
  void aLawAbbreviationBehindReferencePartsYieldsNoFieldName() {
    assertThat(FullTextIdentifiers.extract("§ 35 Abs. 1 Nr. 4 BauGB"))
        .containsExactly("xpar35", "xpar35abs1");
    assertThat(FullTextIdentifiers.extract("§ 35 Abs. 1 Satz 2 BauGB"))
        .containsExactly("xpar35", "xpar35abs1");
    assertThat(FullTextIdentifiers.extract("§ 35 S. 1 BauGB")).containsExactly("xpar35");
    assertThat(FullTextIdentifiers.extract("§ 35 Absatz 2 Halbsatz 1 BauGB"))
        .containsExactly("xpar35", "xpar35abs2");
    assertThat(FullTextIdentifiers.extract("§ 35 Abs. 3 Nr. 1 Hs. 2 BauGB"))
        .containsExactly("xpar35", "xpar35abs3");
    assertThat(FullTextIdentifiers.extract("§ 9 Abs. 1 Nr. 2 Buchst. a BauGB"))
        .containsExactly("xpar9", "xpar9abs1");
    assertThat(FullTextIdentifiers.extract("§ 35 Nummer 4 BauGB")).containsExactly("xpar35");
  }

  /** NFD text, as PDF extraction often yields it, gives the same lexeme as the composed form. */
  @Test
  void decomposedUmlautsYieldTheSameFieldNameAsComposedOnes() {
    String decomposed = "ZAHLUNGSPRU\u0308FUNG";

    assertThat(FullTextIdentifiers.extract(decomposed)).containsExactly("xfldzahlungspruefung");
    assertThat(FullTextIdentifiers.extract("ZAHLUNGSPRÜFUNG"))
        .containsExactly("xfldzahlungspruefung");
  }

  @Test
  void theCapitalSharpSIsAnUppercaseLetter() {
    assertThat(FullTextIdentifiers.extract("STRAẞE")).containsExactly("xfldstrasse");
    assertThat(FullTextIdentifiers.extract("STRASSE")).containsExactly("xfldstrasse");
  }

  /** No exception list: a Binnen-I has the camel-case transition and is taken as well. */
  @Test
  void aBinnenIIsTakenAsCamelCase() {
    assertThat(FullTextIdentifiers.extract("Alle MitarbeiterInnen"))
        .containsExactly("xfldmitarbeiterinnen");
  }

  /** The paragraph lexemes are unchanged next to field names. */
  @Test
  void paragraphLexemesAreUnchangedNextToFieldNames() {
    assertThat(FullTextIdentifiers.extract("§ 35 BauGB, Feld BELEG_NR"))
        .containsExactly("xpar35", "xpar35baugb", "xfldbelegnr");
    assertThat(FullTextIdentifiers.extract("§ 3 Abs. 2 VGS"))
        .containsExactlyInAnyOrderElementsOf(
            List.of("xpar3", "xpar3abs2", "xpar3vgs", "xpar3abs2vgs"));
  }

  /** A base64 blob or hash has the camel-case transition too, but no field name is that long. */
  @Test
  void aWordRunLongerThanAFieldNameProducesNoLexeme() {
    String longRun = "aB".repeat(FullTextIdentifiers.MAX_FIELD_NAME_LENGTH);
    String atTheBound = "aB".repeat(FullTextIdentifiers.MAX_FIELD_NAME_LENGTH / 2);

    assertThat(FullTextIdentifiers.extract(longRun)).isEmpty();
    assertThat(FullTextIdentifiers.extract(atTheBound)).hasSize(1);
  }

  /** Field names count against the same bound, after the other identifier kinds. */
  @Test
  void fieldNamesAreBoundedAfterTheOtherIdentifiers() {
    StringBuilder text = new StringBuilder("§ 35 BauGB ");
    for (int i = 0; i < FullTextIdentifiers.MAX_LEXEMES * 2; i++) {
      text.append("FELD_").append(i).append(' ');
    }

    List<String> lexemes = FullTextIdentifiers.extract(text.toString());

    assertThat(lexemes).hasSize(FullTextIdentifiers.MAX_LEXEMES);
    assertThat(lexemes).startsWith("xpar35", "xpar35baugb");
  }

  /**
   * German administrative texts enumerate behind {@code §§}. Keeping only the first number would
   * lose exactly the reference a question about the second one needs.
   */
  @Test
  void paragraphEnumerationsYieldALexemePerNumber() {
    assertThat(FullTextIdentifiers.extract("§§ 34, 35 BauGB"))
        .containsExactlyInAnyOrderElementsOf(
            List.of("xpar34", "xpar34baugb", "xpar35", "xpar35baugb"));
    assertThat(FullTextIdentifiers.extract("§§ 34 und 35 BauGB")).contains("xpar35baugb");
  }

  /** Two ordinance numbers differing in one digit must not share a lexeme. */
  @Test
  void ordinanceNumbersOfNeighbouringYearsStayApart() {
    assertThat(FullTextIdentifiers.extract("Az. 12/2024"))
        .doesNotContainAnyElementsOf(FullTextIdentifiers.extract("Az. 12/2023"));
  }

  /**
   * A list item is not an identifier: without a separator in the number, "Nr. 5" would flood every
   * chunk with lexemes that mean nothing.
   */
  @Test
  void aPlainListNumberProducesNoLexeme() {
    assertThat(FullTextIdentifiers.extract("Nr. 5 der Anlage")).isEmpty();
  }

  /**
   * An email address survives as one lexeme, symmetric between a chunk's text ("...Kontakt:
   * max.mustermann@example.org...") and a question naming the same address bare - the property
   * {@link #theSameFileNumberYieldsTheSameLexemeInAChunkAndInAQuestion} already pins for file
   * numbers.
   */
  @Test
  void anEmailAddressSurvivesAsOneLexeme() {
    assertThat(FullTextIdentifiers.extract("Kontakt: max.mustermann@example.org"))
        .containsExactly("xmailmaxmustermannexampleorg");
    assertThat(FullTextIdentifiers.extract("Was regelt max.mustermann@example.org?"))
        .containsExactly("xmailmaxmustermannexampleorg");
  }

  /** Two email addresses differing in one local-part component must not share a lexeme. */
  @Test
  void neighbouringEmailAddressesStayApart() {
    assertThat(FullTextIdentifiers.extract("max.mustermann@example.org"))
        .doesNotContainAnyElementsOf(FullTextIdentifiers.extract("erika.musterfrau@example.org"));
  }

  @Test
  void ordinaryProseProducesNothing() {
    assertThat(FullTextIdentifiers.extract("Die Gebührenbefreiung wegen Bedürftigkeit")).isEmpty();
    assertThat(FullTextIdentifiers.extract("")).isEmpty();
    assertThat(FullTextIdentifiers.extract(null)).isEmpty();
  }

  /** Every lexeme is lowercase ASCII alphanumeric - the property that makes it tsquery-safe. */
  @Test
  void everyLexemeIsAsciiAlphanumeric() {
    List<String> lexemes =
        FullTextIdentifiers.extract(
            "§ 35 BauGB, § 3 Abs. 2 VGS, Az. 12/2024, Drucksache 19/1234, 4 K 1023/24.NW");

    assertThat(lexemes).isNotEmpty();
    assertThat(lexemes).allMatch(lexeme -> lexeme.matches("[a-z0-9]+"));
  }

  @Test
  void theLexemeCountIsBounded() {
    StringBuilder manyIdentifiers = new StringBuilder();
    for (int i = 0; i < FullTextIdentifiers.MAX_LEXEMES * 2; i++) {
      manyIdentifiers.append("§ ").append(i).append(" ");
    }

    assertThat(FullTextIdentifiers.extract(manyIdentifiers.toString()))
        .hasSize(FullTextIdentifiers.MAX_LEXEMES);
  }

  /**
   * Java matches a repeated regex group recursively, so an unbounded repetition overflows the stack
   * on a long enough chain. Every repetition in the patterns is bounded; no input text may raise a
   * {@link StackOverflowError} on the write or the question path.
   */
  @Test
  void pathologicallyLongChainsDoNotOverflowTheStack() {
    String enumeration = "§§ 1" + ", 2".repeat(50_000) + " BauGB";
    String referenceParts = "§ 35" + " Abs. 1".repeat(50_000) + " BauGB";
    String fileNumber = "AB" + "-1".repeat(50_000);

    assertThat(FullTextIdentifiers.extract(enumeration)).contains("xpar1", "xpar2");
    assertThat(FullTextIdentifiers.extract(referenceParts)).contains("xpar35", "xpar35abs1");
    assertThat(FullTextIdentifiers.extract(fileNumber)).isNotNull();
  }

  /** Enumerations and reference chains as long as real citations get keep their full lexemes. */
  @Test
  void realisticallyLongChainsKeepAllLexemes() {
    assertThat(FullTextIdentifiers.extract("§§ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 BauGB"))
        .contains("xpar1", "xpar12", "xpar1baugb", "xpar12baugb");
    assertThat(FullTextIdentifiers.extract("§ 35 Abs. 1 Satz 2 Nr. 4 Hs. 1 Buchst. a BauGB"))
        .doesNotContain("xfldbaugb");
  }

  /** Regression guard: keyword patterns and the address pattern stay linear on long runs. */
  @Test
  void longWhitespaceAndDotRunsAreAnalyzedQuickly() {
    String tabs = "\t".repeat(32_000);
    assertTimeoutPreemptively(
        Duration.ofSeconds(2),
        () -> {
          FullTextIdentifiers.extract("Az" + tabs + "x");
          FullTextIdentifiers.extract("Nr" + tabs + "x");
          FullTextIdentifiers.extract("a.".repeat(16_000));
          FullTextIdentifiers.extract("a@" + "a.".repeat(16_000));
        });
  }

  @Test
  void keepsKeywordNumbersAndAddressesAfterTheLinearPatterns() {
    assertThat(FullTextIdentifiers.extract("Az.  :  12/2024")).contains("xakz122024");
    assertThat(FullTextIdentifiers.extract("Erlass Nr. 12/2024")).contains("xnr122024");
    assertThat(FullTextIdentifiers.extract("Kontakt: max.muster@example.org"))
        .contains("xmailmaxmusterexampleorg");
  }

  /**
   * The German analysis chain turns the five spellings of one code into five unrelated lexeme sets
   * ({@code ab08}; {@code ab}, {@code -08}; {@code ab}, {@code 08}; {@code ab.08}). The code lexeme
   * is what joins them, on the write and the question side alike.
   */
  @Test
  void everySpellingOfALetterDigitCodeYieldsTheSameLexeme() {
    for (String spelling :
        List.of(
            "AB08",
            "ab08",
            "AB-08",
            "ab-08",
            "AB 08",
            "ab_08",
            "AB_08",
            "AB.08",
            "AB\u00A008",
            "AB\u201308")) {
      assertThat(FullTextIdentifiers.extract("Gebühr nach Ziffer " + spelling + " der Tabelle"))
          .as(spelling)
          .contains("xkzab08");
    }
  }

  @Test
  void aCodeIsRecognizedNextToPunctuation() {
    assertThat(FullTextIdentifiers.extract("(AB-08)")).contains("xkzab08");
    assertThat(FullTextIdentifiers.extract("Ziffer AB 08, sonst AB 09."))
        .contains("xkzab08", "xkzab09");
    assertThat(FullTextIdentifiers.extract("Was kostet AB08?")).contains("xkzab08");
    assertThat(FullTextIdentifiers.extract("COVID-19")).contains("xkzcovid19");
    assertThat(FullTextIdentifiers.extract("DIN-5008")).contains("xkzdin5008");
  }

  @Test
  void neighbouringCodesStayApart() {
    assertThat(FullTextIdentifiers.extract("AB-08"))
        .doesNotContain("xkzab09", "xkzab8", "xkzabc08");
    assertThat(FullTextIdentifiers.extract("AB 8")).containsExactly("xkzab8");
    assertThat(FullTextIdentifiers.extract("ABC08")).containsExactly("xkzabc08");
  }

  /**
   * A code is one letter block and one digit block. Where either continues - a longer chain, a
   * version, a further number group - the match is not shortened to a code it does not name.
   */
  @Test
  void aLongerChainIsNotShortenedToACode() {
    assertThat(codeLexemes("AB-08-15")).isEmpty();
    assertThat(codeLexemes("X-AB-08")).isEmpty();
    assertThat(codeLexemes("v2.1")).isEmpty();
    assertThat(codeLexemes("OPAA 2.0")).isEmpty();
    assertThat(codeLexemes("AB08a")).isEmpty();
    assertThat(codeLexemes("H2O")).isEmpty();
    assertThat(codeLexemes("FAX 0711 123456")).isEmpty();
    assertThat(codeLexemes("ABC 0711 123456")).isEmpty();
  }

  /**
   * Ordinary words and numbers are never read as a code: a lowercase word before a number with a
   * space or a dot ("ab 08 Uhr", "um 12") is prose, and a separator of more than one character
   * ("Abs. 2", "S. 12") is a reference, not a code.
   */
  @Test
  void ordinaryWordsAndNumbersProduceNoCode() {
    for (String text :
        List.of(
            "Die Frist läuft ab 08 Uhr",
            "Treffen um 12 Uhr am 08.05.2024",
            "Stand: Mai 2024, Version 2.1",
            "nach § 12 Abs. 2 Satz 1",
            "siehe Nr. 5 und S. 12",
            "Telefon 0711 123456, Tel. 0711-123456",
            "Java 21 und Windows 11",
            "Seite 3 von 12, Kapitel 4.2",
            "ab.08 und um.12",
            "Bebauungsplan nach BauGB 2017")) {
      assertThat(codeLexemes(text)).as(text).isEmpty();
    }
  }

  @Test
  void theSameCodeYieldsTheSameLexemeInAChunkAndInAQuestion() {
    List<String> chunk =
        FullTextIdentifiers.extract("Die Gebühr nach Tarifstelle AB-08 beträgt 40 Euro.");
    List<String> question = FullTextIdentifiers.extract("Wie hoch ist die Gebühr ab_08?");

    assertThat(chunk).contains("xkzab08");
    assertThat(question).contains("xkzab08");
  }

  /** Codes are structure, never a word form the query path could demote as common. */
  @Test
  void aCodeIsNoWordForm() {
    assertThat(FullTextIdentifiers.analyze("ABCDE 12").wordForms()).doesNotContainKey("xkzabcde12");
    assertThat(FullTextIdentifiers.analyze("ABCDE 12").all()).contains("xkzabcde12");
  }

  /** Codes take their place before field names under the lexeme bound. */
  @Test
  void codesAreKeptBeforeFieldNames() {
    StringBuilder text = new StringBuilder();
    for (int i = 0; i < FullTextIdentifiers.MAX_LEXEMES * 2; i++) {
      text.append("FELDNAME")
          .append((char) ('A' + i % 26))
          .append((char) ('A' + i / 26))
          .append(' ');
    }
    text.append("AB-08");

    assertThat(FullTextIdentifiers.extract(text.toString())).contains("xkzab08");
  }

  /**
   * A table row extracted without cell separators puts the price or quantity right behind the code,
   * behind a space, a tab or a line break; the code must still be recognized there.
   */
  @Test
  void aCodeFollowedByAnotherNumberIsStillRecognized() {
    for (String text :
        List.of(
            "AB08 40,00 EUR",
            "AB-08 2 Stück",
            "AB-08\t40,00",
            "AB-08\n12",
            "Tarifstelle AB08 1 Stunde",
            "AB 08 40,00 EUR",
            "AB 08\t2 Stück",
            "AB 08 150,00 EUR",
            "AB 08 250 Stück")) {
      assertThat(FullTextIdentifiers.extract(text)).as(text).contains("xkzab08");
    }
  }

  /**
   * In all-caps prose a spaced number behind a common word is a time, page or count, and a single
   * spaced letter is too weak a block to call a code; both forms stay codes without the space.
   */
  @Test
  void uppercaseProseAndSingleSpacedLettersProduceNoCode() {
    for (String text :
        List.of(
            "AB 08 UHR",
            "UM 12 UHR",
            "SEITE 3 VON 12",
            "STAND MAI 2024",
            "KW 12",
            "A 1",
            "B.2",
            "1. APRIL 2024",
            "JANUAR 2024",
            "STAND APRIL 2024",
            "ABSATZ 2",
            "SATZ 1 ZIFFER 3",
            "AB 18:00",
            "AB18:00")) {
      assertThat(codeLexemes(text)).as(text).isEmpty();
    }
    assertThat(codeLexemes("A1")).containsExactly("xkza1");
    assertThat(codeLexemes("A-1")).containsExactly("xkza1");
    assertThat(codeLexemes("v1")).containsExactly("xkzv1");
  }

  private static List<String> codeLexemes(String text) {
    return FullTextIdentifiers.extract(text).stream()
        .filter(lexeme -> lexeme.startsWith("xkz"))
        .toList();
  }

  @Test
  void onlyLexemesOfFieldNamesCountAsFieldNames() {
    assertThat(FullTextIdentifiers.extract("BELEG_NR nach § 34 für AB-08"))
        .filteredOn(FullTextIdentifiers::isFieldName)
        .containsExactly("xfldbelegnr");
  }
}
