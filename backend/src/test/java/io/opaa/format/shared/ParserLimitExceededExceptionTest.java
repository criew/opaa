package io.opaa.format.shared;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

/** The one count check every reader's parser ceilings use, and its one wording. */
class ParserLimitExceededExceptionTest {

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

  @Test
  void everyCountedLimitUsesTheSameWording() {
    assertThatCode(() -> ParserLimitExceededException.requireWithin(3, 3, "ODS spreadsheet", "row"))
        .doesNotThrowAnyException();
    assertThatThrownBy(
            () -> ParserLimitExceededException.requireWithin(4, 3, "ODS spreadsheet", "row"))
        .isInstanceOf(ParserLimitExceededException.class)
        .hasMessage("ODS spreadsheet exceeds the configured row limit of 3");
  }
}
