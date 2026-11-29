package io.opaa.format.file.pdf;

import io.opaa.format.shared.ParserLimitExceededException;
import java.io.IOException;
import java.util.zip.DataFormatException;
import org.apache.pdfbox.contentstream.operator.MissingOperandException;
import org.apache.pdfbox.contentstream.operator.Operator;
import org.apache.pdfbox.contentstream.operator.OperatorName;
import org.apache.pdfbox.contentstream.operator.state.EmptyGraphicsStackException;
import org.apache.pdfbox.filter.MissingImageReaderException;
import org.apache.pdfbox.pdmodel.MissingResourceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * The operators PDFBox failed on while one PDF was read or rendered, counted against their limit in
 * place of {@code PDFStreamEngine#operatorException}, which logs every one it skips with a stack
 * trace. What PDFBox skips is skipped here without a log line; what it rethrows is rethrown. {@link
 * #report} logs one summary at WARN. Not thread-safe, like {@link PdfReadBudget}.
 */
final class PdfBrokenOperators {

  private static final Logger log = LoggerFactory.getLogger(PdfBrokenOperators.class);

  private final long limit;
  private long count;
  private String firstFailure;
  private boolean reported;

  PdfBrokenOperators(long limit) {
    this.limit = limit;
  }

  /**
   * Counts {@code operator}, which failed with {@code e}; throws {@link
   * ParserLimitExceededException} once the count exceeds the limit, else {@code e} where PDFBox
   * would rethrow it, else returns and the operator is skipped.
   */
  void failed(Operator operator, IOException e) throws IOException {
    if (count++ == 0) {
      firstFailure = e.getClass().getSimpleName();
    }
    if (count > limit) {
      throw new ParserLimitExceededException(
          "PDF content exceeds the configured limit of " + limit + " broken operators");
    }
    if (!skippedByPdfBox(operator, e)) {
      throw e;
    }
  }

  /** Logs once, at WARN without stack trace, how many operators failed; nothing when none did. */
  void report() {
    if (count > 0 && !reported) {
      reported = true;
      log.warn(
          "PDF content has {} broken operators, counted in every pass; the first failed with {}",
          count,
          firstFailure);
    }
  }

  /**
   * Whether {@code PDFStreamEngine#operatorException} of PDFBox 3.0.8 logs {@code e} and goes on
   * rather than rethrowing it; recheck on a PDFBox update ({@code PdfBrokenOperatorsTest}).
   */
  static boolean skippedByPdfBox(Operator operator, IOException e) {
    return e instanceof MissingOperandException
        || e instanceof MissingResourceException
        || e instanceof MissingImageReaderException
        || e instanceof EmptyGraphicsStackException
        || OperatorName.DRAW_OBJECT.equals(operator.getName())
        || e.getCause() instanceof DataFormatException;
  }
}
