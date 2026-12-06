package io.opaa.format.shared;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;

/** The one text character check every format shares, and its one wording. */
class ParserLimitPropertiesTest {

  private static final ParserLimitProperties LIMIT =
      new ParserLimitProperties(10, 0, 0, 0, 0, 0, 0, 0, 0, 0);

  @Test
  void chunksUpToTheLimitPass() {
    assertThatCode(
            () ->
                LIMIT.requireTextWithinLimit(
                    List.of(new Document("12345"), new Document("67890")), "Test document"))
        .doesNotThrowAnyException();
  }

  @Test
  void chunksPastTheLimitTogetherFailNamingTheSubject() {
    assertThatThrownBy(
            () ->
                LIMIT.requireTextWithinLimit(
                    List.of(new Document("123456"), new Document("78901")), "Test document"))
        .isInstanceOf(ParserLimitExceededException.class)
        .hasMessage("Test document exceeds the configured text character limit of 10");
  }

  @Test
  void aRunningCountAtTheLimitPassesAndOneMoreFails() {
    assertThatCode(
            () -> ParserLimitExceededException.requireTextCharactersWithin(10, 10, "Counter"))
        .doesNotThrowAnyException();
    assertThatThrownBy(
            () -> ParserLimitExceededException.requireTextCharactersWithin(11, 10, "Counter"))
        .isInstanceOf(ParserLimitExceededException.class)
        .hasMessage("Counter exceeds the configured text character limit of 10");
  }
}
