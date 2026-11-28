package io.opaa.format.stream.confluencestorage;

import io.opaa.format.DocumentFormat;
import io.opaa.format.DocumentFormatResult;
import io.opaa.format.DocumentFormatSource;
import io.opaa.format.shared.HeadingSectionSplitter;
import io.opaa.format.shared.HeadingSectionSplitter.Event;
import io.opaa.format.shared.XhtmlEventBuilder;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import org.jsoup.Jsoup;
import org.jsoup.parser.Parser;
import org.springframework.ai.document.Document;

/**
 * Turns a Confluence storage-format body into heading-section chunks (ADR-0023); admits nothing, is
 * called by {@code DocumentIngestService#ingest}. {@link XhtmlEventBuilder} plus {@link
 * ConfluenceElementRule}/{@link ConfluenceMacroRules}; h1-h3 cut ({@link #MAX_CUTTING_LEVEL}), path
 * as first line and location. Space key and hierarchy path are written by the ingest.
 */
public class ConfluenceStorageFormat implements DocumentFormat {

  public static final String ID = "confluence";
  static final short VERSION = 5;

  /** h1-h3 open a new chunk, like the HTML and Markdown pipelines; h4-h6 fold into the text. */
  static final int MAX_CUTTING_LEVEL = 3;

  private final HeadingSectionSplitter splitter;

  public ConfluenceStorageFormat(HeadingSectionSplitter splitter) {
    this.splitter = splitter;
  }

  @Override
  public String id() {
    return ID;
  }

  @Override
  public short version() {
    return VERSION;
  }

  @Override
  public String chunkingFingerprint() {
    return splitter.chunkingFingerprint();
  }

  @Override
  public String unrecordedChunkingFingerprint() {
    return HeadingSectionSplitter.UNRECORDED_CHUNKING_FINGERPRINT;
  }

  @Override
  public DocumentFormatResult run(DocumentFormatSource source) {
    String body = bodyOf(source);
    if (body == null || body.isBlank()) {
      return DocumentFormatResult.noContent();
    }
    // The XML parser keeps the namespaced macro elements intact; the HTML parser would not.
    org.jsoup.nodes.Document document = Jsoup.parse(body, "", Parser.xmlParser());
    List<Event> events = new XhtmlEventBuilder(ConfluenceElementRule.INSTANCE).build(document);
    List<Document> chunks = splitter.chunk(events, MAX_CUTTING_LEVEL);
    if (chunks.isEmpty()) {
      return DocumentFormatResult.noExtractableText();
    }
    return DocumentFormatResult.chunked(chunks);
  }

  private static String bodyOf(DocumentFormatSource source) {
    if (source.file() == null) {
      return source.extractedText();
    }
    try {
      return Files.readString(source.file(), StandardCharsets.UTF_8);
    } catch (IOException e) {
      throw new UncheckedIOException("Could not read Confluence body " + source.fileName(), e);
    }
  }
}
