package io.opaa.format.file.pdf;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import io.opaa.format.DocumentFormatRunner;
import io.opaa.format.DocumentFormatSource;
import io.opaa.format.shared.HeadingSectionSplitterFixture;
import io.opaa.format.shared.ParserLimitProperties;
import io.opaa.test.LogCapture;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.LoggerFactory;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.EnumerablePropertySource;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;

/**
 * Regression guard for #3927: PDFBox logs once per operator, array element or token it cannot use,
 * at WARN and at ERROR, without counting it as a broken operator. Under the levels {@code
 * application.yml} sets for {@code org.apache.pdfbox} and {@code org.apache.fontbox}, applied here
 * as Spring Boot applies them, a page of 10,000 such elements leaves a handful of log events when
 * it is read and rendered.
 */
class PdfLibraryLogTest {

  private static final int HANDFUL = 5;
  private static final int REPEATS = 10_000;
  private static final List<String> LIBRARIES = List.of("org.apache.pdfbox", "org.apache.fontbox");

  @TempDir Path tempDir;

  private final Map<Logger, Level> previousLevels = new LinkedHashMap<>();

  @BeforeEach
  void applyConfiguredLevels() throws IOException {
    firstDocumentLevels()
        .forEach(
            (name, level) -> {
              Logger logger = (Logger) LoggerFactory.getLogger(name);
              previousLevels.put(logger, logger.getLevel());
              logger.setLevel(Level.toLevel(level));
            });
  }

  @AfterEach
  void restoreLevels() {
    previousLevels.forEach(Logger::setLevel);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "0 0 Td", // text-line matrix missing outside BT
        "/X 1 Tf", // font not in resources
        "h", // close path without a path
        "/X gs", // graphics state not in resources, logged at ERROR
        "BT (a) Tj ET", // text without a font
        "BT /F1 1 Tf [[1]] TJ ET", // nested array in TJ, logged at ERROR
        "/X sh", // shading not in resources, logged at ERROR while rendering
        "[1 a] 0 d" // unparsable array element in the content stream
      })
  void aPageRepeatingAnUnusableElementLeavesAHandfulOfEvents(String unit) throws IOException {
    Path file = page(unit + "\n");

    List<ILoggingEvent> events;
    try (LogCapture capture = LogCapture.ofAllLoggers()) {
      DocumentFormatRunner.run(
          new PdfDocumentFormat(HeadingSectionSplitterFixture.DEFAULT),
          DocumentFormatSource.ofFile(file, "unit.pdf"),
          result -> {});
      new PdfPages(ParserLimitProperties.DEFAULTS).render(file, (number, png) -> {});
      events =
          capture.events().stream()
              .filter(
                  event ->
                      event.getLoggerName().startsWith("org.apache.")
                          || event.getLoggerName().startsWith("io.opaa.format"))
              .toList();
    }

    assertThat(events).hasSizeLessThanOrEqualTo(HANDFUL);
  }

  /** The levels hold for every profile: no later document of application.yml sets them again. */
  @Test
  void noProfileOverridesTheLibraryLevels() throws IOException {
    List<PropertySource<?>> documents = documents();
    for (PropertySource<?> document : documents.subList(1, documents.size())) {
      for (String name : ((EnumerablePropertySource<?>) document).getPropertyNames()) {
        assertThat(LIBRARIES).noneMatch(library -> name.startsWith("logging.level." + library));
      }
    }
  }

  private static Map<String, String> firstDocumentLevels() throws IOException {
    EnumerablePropertySource<?> first = (EnumerablePropertySource<?>) documents().getFirst();
    Map<String, String> levels = new LinkedHashMap<>();
    for (String name : first.getPropertyNames()) {
      String logger = name.substring(Math.min(name.length(), "logging.level.".length()));
      if (name.startsWith("logging.level.") && LIBRARIES.stream().anyMatch(logger::startsWith)) {
        levels.put(logger, String.valueOf(first.getProperty(name)));
      }
    }
    return levels;
  }

  private static List<PropertySource<?>> documents() throws IOException {
    return new YamlPropertySourceLoader()
        .load("application.yml", new ClassPathResource("application.yml"));
  }

  /** One page whose content repeats {@code unit} {@link #REPEATS} times, with a font /F1. */
  private Path page(String unit) throws IOException {
    Path file = tempDir.resolve("unit.pdf");
    try (PDDocument doc = new PDDocument()) {
      PDPage page = new PDPage(PDRectangle.A6);
      PDResources resources = new PDResources();
      resources.put(COSName.getPDFName("F1"), new PDType1Font(Standard14Fonts.FontName.HELVETICA));
      page.setResources(resources);
      doc.addPage(page);
      PDStream content = new PDStream(doc);
      try (OutputStream out = content.createOutputStream(COSName.FLATE_DECODE)) {
        out.write(unit.repeat(REPEATS).getBytes(StandardCharsets.US_ASCII));
      }
      page.setContents(content);
      doc.save(file.toFile());
    }
    return file;
  }
}
