package io.opaa.format.chunk;

import org.apache.tika.sax.BodyContentHandler;
import org.xml.sax.Attributes;
import org.xml.sax.SAXException;

/**
 * Tika body handler writing a form feed ({@link ChunkLocationResolver#PAGE_BREAK}) at every page
 * start after the first ({@code <div class="page">}), turned into "S. n" locations and stripped by
 * {@link ChunkingService} before embedding.
 */
public final class PageMarkingContentHandler extends BodyContentHandler {

  private static final char[] PAGE_BREAK = {ChunkLocationResolver.PAGE_BREAK};

  private int pagesStarted;

  public PageMarkingContentHandler() {
    super(-1);
  }

  /** Stops with Tika's write-limit exception after {@code writeLimit} characters. */
  public PageMarkingContentHandler(int writeLimit) {
    super(writeLimit);
  }

  @Override
  public void startElement(String uri, String localName, String name, Attributes atts)
      throws SAXException {
    if ("div".equals(localName) && "page".equals(atts.getValue("class"))) {
      if (pagesStarted > 0) {
        characters(PAGE_BREAK, 0, 1);
      }
      pagesStarted++;
    }
    super.startElement(uri, localName, name, atts);
  }
}
