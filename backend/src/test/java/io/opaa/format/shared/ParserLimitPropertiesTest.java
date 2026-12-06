package io.opaa.format.shared;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;

/** The text character check over a document's chunks, in the shared wording. */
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
}
