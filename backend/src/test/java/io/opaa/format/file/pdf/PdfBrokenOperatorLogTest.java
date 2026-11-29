package io.opaa.format.file.pdf;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import io.opaa.format.DocumentFormatResult;
import io.opaa.format.DocumentFormatRunner;
import io.opaa.format.DocumentFormatSource;
import io.opaa.format.shared.HeadingSectionSplitterFixture;
import io.opaa.format.shared.ParserLimitProperties;
import io.opaa.test.LogCapture;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * Regression guard for #3927: a broken operator PDFBox skips is counted, not logged one by one. A
 * document of thousands of {@code Td} without operands leaves a handful of log events from PDFBox
 * and the format module, one of them a summary at WARN without stack trace, whether the document is
 * read, refused at its limit or rendered for text recognition.
 */
class PdfBrokenOperatorLogTest {

  /** The most events one document may log from PDFBox and the format module. */
  private static final int HANDFUL = 5;

  @TempDir Path tempDir;

  private final PdfDocumentFormat pipeline =
      new PdfDocumentFormat(HeadingSectionSplitterFixture.DEFAULT);

  @Test
  void brokenOperatorsBelowTheLimitLeaveOneSummary() throws IOException {
    Path file = pages(1, 1_000);

    List<ILoggingEvent> events;
    try (LogCapture capture = LogCapture.ofAllLoggers()) {
      DocumentFormatRunner.run(pipeline, DocumentFormatSource.ofFile(file, "few.pdf"), r -> {});
      events = pdfEvents(capture);
    }

    assertThat(events).hasSizeLessThanOrEqualTo(HANDFUL);
    assertOneSummary(events);
  }

  @Test
  void brokenOperatorsPastTheLimitLeaveOneSummaryAndTheFailure() throws IOException {
    long limit = ParserLimitProperties.DEFAULTS.maxPdfBrokenOperators();
    Path file = pages(1, (int) limit + 1);

    DocumentFormatResult result;
    List<ILoggingEvent> events;
    try (LogCapture capture = LogCapture.ofAllLoggers()) {
      result =
          DocumentFormatRunner.run(
              pipeline, DocumentFormatSource.ofFile(file, "many.pdf"), r -> {});
      events = pdfEvents(capture);
    }

    assertThat(result.outcome()).isEqualTo(DocumentFormatResult.Outcome.PARSE_FAILED);
    assertThat(events).hasSizeLessThanOrEqualTo(HANDFUL);
    assertOneSummary(events);
  }

  @Test
  void renderingPagesOfBrokenOperatorsLeavesOneSummary() throws IOException {
    Path file = pages(3, 1_000);
    List<Integer> rendered = new ArrayList<>();

    List<ILoggingEvent> events;
    try (LogCapture capture = LogCapture.ofAllLoggers()) {
      new PdfPages(ParserLimitProperties.DEFAULTS)
          .render(file, (number, png) -> rendered.add(number));
      events = pdfEvents(capture);
    }

    assertThat(rendered).containsExactly(1, 2, 3);
    assertThat(events).hasSizeLessThanOrEqualTo(HANDFUL);
    assertOneSummary(events);
  }

  /** Broken operators count over every rendered page of a document, as they do when it is read. */
  @Test
  void brokenOperatorsCountOverAllRenderedPages() throws IOException {
    Path file = pages(3, 400);
    PdfPages fewBroken = new PdfPages(new ParserLimitProperties(0, 0, 0, 0, 0, 0, 0, 0, 0, 1_000));

    assertThatThrownBy(() -> fewBroken.render(file, (number, png) -> {}))
        .isInstanceOf(PdfPages.PageOverLimitException.class)
        .hasRootCauseMessage("PDF content exceeds the configured limit of 1000 broken operators")
        .satisfies(
            e -> assertThat(((PdfPages.PageOverLimitException) e).pageNumber()).isEqualTo(3));
  }

  private static void assertOneSummary(List<ILoggingEvent> events) {
    assertThat(events)
        .filteredOn(event -> event.getFormattedMessage().contains("broken operators"))
        .singleElement()
        .satisfies(
            summary -> {
              assertThat(summary.getLevel()).isEqualTo(Level.WARN);
              assertThat(summary.getThrowableProxy()).isNull();
            });
  }

  private static List<ILoggingEvent> pdfEvents(LogCapture capture) {
    return capture.events().stream()
        .filter(
            event ->
                event.getLoggerName().startsWith("org.apache.pdfbox")
                    || event.getLoggerName().startsWith("io.opaa.format"))
        .toList();
  }

  /** A PDF of {@code count} pages, each a text object of {@code broken} {@code Td} alone. */
  private Path pages(int count, int broken) throws IOException {
    Path file = tempDir.resolve("broken-" + count + "-" + broken + ".pdf");
    byte[] content = ("BT\n" + "Td\n".repeat(broken) + "ET\n").getBytes(StandardCharsets.US_ASCII);
    try (PDDocument doc = new PDDocument()) {
      for (int i = 0; i < count; i++) {
        PDPage page = new PDPage(PDRectangle.A6);
        doc.addPage(page);
        PDStream stream = new PDStream(doc);
        try (OutputStream out = stream.createOutputStream(COSName.FLATE_DECODE)) {
          out.write(content);
        }
        page.setContents(stream);
      }
      doc.save(file.toFile());
    }
    return file;
  }
}
