package io.opaa.query.absence;

import static org.assertj.core.api.Assertions.assertThat;

import io.opaa.indexing.chunk.FullTextIdentifiers;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

class QuestionKeyTermsTest {

  @Test
  void readsIdentifiersAndContentWordsWithoutQuestionWords() {
    QuestionKeyTerms terms =
        QuestionKeyTerms.of(
            "Welche Gebühr gilt nach § 34 und Tarifstelle AB-08 für die BAföG-Stelle?");

    assertThat(terms.identifiers()).containsExactly("§ 34", "AB-08");
    assertThat(terms.words()).contains("gebühr", "tarifstelle").doesNotContain("welche");
    assertThat(terms.searchQuery()).startsWith("§ 34 AB-08 ");
  }

  @Test
  void readsAnUppercaseAbbreviationAsAnIdentifier() {
    assertThat(QuestionKeyTerms.of("Was kostet ein Zugang zu ELSTER?").identifiers())
        .containsExactly("ELSTER");
  }

  @Test
  void anUppercaseQuestionWordIsNoIdentifier() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("WELCHE FRIST GILT?");

    assertThat(terms.identifiers()).isEmpty();
    assertThat(terms.words()).doesNotContain("welche");
  }

  @Test
  void anAllCapsQuestionReadsNoFunctionWordsAndNoNames() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("WIE IST DIE FRIST?");

    assertThat(terms.identifiers()).isEmpty();
    assertThat(terms.words()).containsExactly("frist");
    assertThat(terms.matches("Wie ist die Lage?")).isFalse();
  }

  @Test
  void anAllCapsQuestionWithSharpSIsStillAllCaps() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("WIE HOCH IST DIE GEBÜHR FÜR DIE STRAßE?");

    assertThat(terms.identifiers()).isEmpty();
    assertThat(terms.words()).containsExactly("gebühr", "straße");
  }

  @Test
  void anAllCapsVerbIsNoIdentifier() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("WIE LANGE DAUERT DIE BEARBEITUNG VON AB-08?");

    assertThat(terms.identifiers()).containsExactly("AB-08");
    assertThat(terms.words()).contains("dauert", "bearbeitung").doesNotContain("wie", "die");
  }

  @Test
  void anAbbreviationInAMixedCaseQuestionStaysAndAFunctionWordDoesNot() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Gilt die DSGVO auch FÜR Bauakten?");

    assertThat(terms.words()).contains("dsgvo", "bauakten").doesNotContain("für");
  }

  @Test
  void aPassageMatchesByAnIdentifierAsAWholeToken() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Wie hoch ist die Gebühr nach Tarifstelle AB-08?");

    assertThat(terms.matches("Tarifstelle ab-08: 12 Euro")).isTrue();
    assertThat(terms.matches("Tarifstelle AB-081: 40 Euro")).isFalse();
    assertThat(terms.matches("Die Gebühr der Tarifstelle AB-07 beträgt 9 Euro")).isFalse();
  }

  @Test
  void aParagraphMatchesWithOrWithoutTheSpace() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Was regelt §34?");

    assertThat(terms.matches("Nach § 34 Abs. 2 gilt")).isTrue();
    assertThat(terms.matches("Nach § 341 gilt")).isFalse();
  }

  @Test
  void withoutIdentifiersAPassageNeedsTwoContentWordsByTheirStem() {
    QuestionKeyTerms terms =
        QuestionKeyTerms.of("Welche Gebühren fallen beim Bewohnerparkausweis an?");

    assertThat(terms.matches("Für den Bewohnerparkausweis wird eine Gebühr erhoben.")).isTrue();
    assertThat(terms.matches("Die Gebühr für Sondernutzungen")).isFalse();
  }

  @Test
  @Timeout(value = 2, unit = TimeUnit.SECONDS, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
  void aLongRunOfParagraphSignsIsReadInLinearTime() {
    String signs = "§".repeat(200_000);

    QuestionKeyTerms terms = QuestionKeyTerms.of("Was regelt " + signs + " x §§ 34?");
    QuestionKeyTerms paragraph = QuestionKeyTerms.of("Was regelt § 34?");

    assertThat(paragraph.matches(signs + " " + signs + "x")).isFalse();
    assertThat(paragraph.mentionedIn(signs + "a" + signs)).isFalse();
    assertThat(terms.identifiers()).isNotNull();
    assertThat(QuestionKeyTerms.of(signs + " 34").identifiers()).isEmpty();
  }

  @Test
  void aParagraphAfterSeveralSignsIsStillRead() {
    assertThat(QuestionKeyTerms.of("Was regelt §§ 34?").identifiers()).containsExactly("§ 34");
  }

  @Test
  void aQuestionWithoutKeyTermsMatchesNothing() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Und was ist mit dem?");

    assertThat(terms.isEmpty()).isTrue();
    assertThat(terms.matches("Irgendein Text")).isFalse();
  }

  @Test
  void anIdentifierMatchesInAnySpellingTheSearchReadsAsTheSame() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Was kostet Tarifstelle AB08?");

    assertThat(terms.matches("Tarifstelle AB-08: 12 Euro")).isTrue();
    assertThat(terms.matches("Tarifstelle AB-081: 40 Euro")).isFalse();
  }

  @Test
  void aSpacedCodeIsReadAsAnIdentifierAndSearched() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Was kostet AB 08?");

    assertThat(terms.spellings()).containsExactly("AB 08");
    assertThat(terms.searchQuery()).contains("AB 08");
    assertThat(terms.matches("Tarifstelle AB-08: 12 Euro")).isTrue();
    assertThat(terms.matches("Tarifstelle AB-07: 12 Euro")).isFalse();
    assertThat(terms.matches("Der Tarif gilt ab 08:00 Uhr.")).isFalse();
    assertThat(terms.mentionedIn("Geöffnet ab 08 Uhr")).isTrue();
  }

  @Test
  void aCodeOnlyTheSearchReadsKeepsTheWordsMatching() {
    assertThat(
            QuestionKeyTerms.of("Welche Leistungen gibt es nach SGB 2 beim Bürgergeld?")
                .matches("Bürgergeld nach SGB II: Leistungen zum Lebensunterhalt"))
        .isTrue();
    assertThat(
            QuestionKeyTerms.of("Welche Regeln gelten zu COVID 19 in Schulen?")
                .matches("Regeln während der COVID-19-Pandemie in Schulen"))
        .isTrue();
    assertThat(
            QuestionKeyTerms.of("WELCHE REGELN GELTEN AB 18 JAHREN FÜR DEN JUGENDSCHUTZ?")
                .matches("Diese Regeln zum Jugendschutz gelten überall"))
        .isTrue();
  }

  @Test
  void everyParagraphOfALongEnumerationIsSearched() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Was regeln §§ 1, 2, 3, 4, 5, 6 BauGB?");

    assertThat(FullTextIdentifiers.extract(terms.searchQuery()))
        .contains("xpar1", "xpar4", "xpar6");
    assertThat(terms.matches("Nach § 6 BauGB gilt")).isTrue();
  }

  @Test
  void aSpellingStartsAtItsIdentifierNotAtTheWordsBeforeIt() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Was gilt nach §§ 1, 2, 3, 4, 5, 6 BauGB?");

    assertThat(terms.spellings()).containsExactly("§§ 1, 2, 3, 4, 5, 6 BauGB");
  }

  @Test
  @Timeout(value = 2, unit = TimeUnit.SECONDS, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
  void aLongQuestionFullOfNumbersIsReadQuickly() {
    StringBuilder question = new StringBuilder("Was gilt für");
    for (int i = 0; question.length() < QuestionKeyTerms.MAX_QUESTION_CHARS; i++) {
      question.append(" § ").append(i).append(" und K").append(i);
    }

    assertThat(QuestionKeyTerms.of(question.toString()).isEmpty()).isFalse();
  }

  @Test
  void everyParagraphOfAnEnumerationCounts() {
    QuestionKeyTerms terms = QuestionKeyTerms.of("Was regeln §§ 34, 35 BauGB?");

    assertThat(terms.matches("Nach § 35 BauGB gilt im Außenbereich")).isTrue();
    assertThat(terms.matches("Nach § 36 BauGB gilt")).isFalse();
  }
}
