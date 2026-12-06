package io.opaa.format.shared;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

/** The one text character check every reader's running count uses, and its one wording. */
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
}
