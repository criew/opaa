package io.opaa.format.file.pdf;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.opaa.format.shared.ParserLimitExceededException;
import java.io.EOFException;
import java.io.IOException;
import java.lang.reflect.Constructor;
import java.util.List;
import java.util.stream.Stream;
import java.util.zip.DataFormatException;
import org.apache.pdfbox.contentstream.PDFStreamEngine;
import org.apache.pdfbox.contentstream.operator.MissingOperandException;
import org.apache.pdfbox.contentstream.operator.Operator;
import org.apache.pdfbox.contentstream.operator.OperatorName;
import org.apache.pdfbox.contentstream.operator.state.EmptyGraphicsStackException;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.filter.MissingImageReaderException;
import org.apache.pdfbox.pdmodel.MissingResourceException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * {@link PdfBrokenOperators} skips exactly what {@code PDFStreamEngine#operatorException} of the
 * PDFBox on the classpath skips and rethrows the rest; a PDFBox update that changes the cases fails
 * here.
 */
class PdfBrokenOperatorsTest {

  static Stream<Arguments> failures() throws ReflectiveOperationException {
    Operator showText = Operator.getOperator(OperatorName.SHOW_TEXT);
    Operator drawObject = Operator.getOperator(OperatorName.DRAW_OBJECT);
    Constructor<EmptyGraphicsStackException> emptyStack =
        EmptyGraphicsStackException.class.getDeclaredConstructor();
    emptyStack.setAccessible(true);
    return Stream.of(
        Arguments.of(showText, new MissingOperandException(showText, List.of())),
        Arguments.of(showText, new MissingResourceException("missing")),
        Arguments.of(showText, new MissingImageReaderException("missing")),
        Arguments.of(showText, emptyStack.newInstance()),
        Arguments.of(drawObject, new IOException("form failed")),
        Arguments.of(showText, new IOException("inflate", new DataFormatException())),
        Arguments.of(showText, new IOException("other")),
        Arguments.of(showText, new EOFException("truncated")));
  }

  @ParameterizedTest
  @MethodSource("failures")
  void skipsWhatPdfBoxSkips(Operator operator, IOException e) {
    boolean pdfBoxSkips = pdfBoxSkips(operator, e);

    assertThat(PdfBrokenOperators.skippedByPdfBox(operator, e)).isEqualTo(pdfBoxSkips);
    if (pdfBoxSkips) {
      assertThatCode(() -> new PdfBrokenOperators(10).failed(operator, e))
          .doesNotThrowAnyException();
    } else {
      assertThatThrownBy(() -> new PdfBrokenOperators(10).failed(operator, e)).isSameAs(e);
    }
  }

  @Test
  void anOperatorPastTheLimitThrowsTheLimit() throws IOException {
    Operator showText = Operator.getOperator(OperatorName.SHOW_TEXT);
    PdfBrokenOperators broken = new PdfBrokenOperators(1);
    broken.failed(showText, new MissingOperandException(showText, List.of()));

    assertThatThrownBy(
            () -> broken.failed(showText, new MissingOperandException(showText, List.of())))
        .isInstanceOf(ParserLimitExceededException.class)
        .hasMessage("PDF content exceeds the configured limit of 1 broken operators");
  }

  private static boolean pdfBoxSkips(Operator operator, IOException e) {
    try {
      new Engine().handle(operator, e);
      return true;
    } catch (IOException thrown) {
      assertThat(thrown).isSameAs(e);
      return false;
    }
  }

  private static final class Engine extends PDFStreamEngine {
    void handle(Operator operator, IOException e) throws IOException {
      operatorException(operator, List.<COSBase>of(), e);
    }
  }
}
