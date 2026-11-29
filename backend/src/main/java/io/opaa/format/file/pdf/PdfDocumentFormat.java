package io.opaa.format.file.pdf;

import io.opaa.format.DocumentFormatResult;
import io.opaa.format.DocumentFormatSource;
import io.opaa.format.DocumentProperties;
import io.opaa.format.FileDocumentFormat;
import io.opaa.format.FormatAdmission;
import io.opaa.format.chunk.ChunkAnchor;
import io.opaa.format.chunk.ChunkAnchors;
import io.opaa.format.chunk.ChunkMetadataKeys;
import io.opaa.format.shared.DocumentTitleLine;
import io.opaa.format.shared.HeadingSectionSplitter;
import io.opaa.format.shared.ParserLimitProperties;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.apache.pdfbox.cos.COSDictionary;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDDocumentInformation;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.graphics.PDXObject;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.pdfbox.pdmodel.interactive.documentnavigation.outline.PDDocumentOutline;
import org.apache.pdfbox.pdmodel.interactive.documentnavigation.outline.PDOutlineItem;
import org.apache.pdfbox.pdmodel.interactive.documentnavigation.outline.PDOutlineNode;
import org.springframework.ai.document.Document;

/**
 * The PDF pipeline via PDFBox: with an outline every entry is a heading at its level (no depth cap;
 * several entries split a page), else one chunk per non-blank page; anchors name pages. Each page
 * is extracted once; ruled tables one line per row ({@link PdfPageText}). All-blank text, or over
 * half the pages image-only, is {@code NO_EXTRACTABLE_TEXT}. Bounded by {@link
 * ParserLimitProperties#maxTextCharacters()}, {@link ParserLimitProperties#maxPdfPages()}, {@link
 * PdfLoading}, {@link #MAX_OUTLINE_DEPTH} and {@link #MAX_OUTLINE_ITEMS}, each item visited once.
 */
public class PdfDocumentFormat extends FileDocumentFormat<PdfDocumentFormat.PdfContent> {

  static final String ID = "pdf";
  static final short VERSION = 6;

  /** Outline nesting deeper than this is not walked; its entries fold into their ancestor. */
  static final int MAX_OUTLINE_DEPTH = 64;

  /** Outline items visited per document; the walk stops there and keeps what it has. */
  static final int MAX_OUTLINE_ITEMS = 50_000;

  private final HeadingSectionSplitter splitter;
  private final ParserLimitProperties limits;

  public PdfDocumentFormat(HeadingSectionSplitter splitter) {
    this(splitter, ParserLimitProperties.DEFAULTS);
  }

  public PdfDocumentFormat(HeadingSectionSplitter splitter, ParserLimitProperties limits) {
    this.splitter = splitter;
    this.limits = limits;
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
  public Set<FormatAdmission> admittedFormats() {
    return Set.of(FormatAdmission.detectedAs(".pdf", "application/pdf"));
  }

  /**
   * One PDF's extraction, as plain data outliving the {@link PDDocument}: {@code pageTexts} in page
   * order, the flattened outline, and the Info dictionary's own properties.
   */
  public record PdfContent(
      List<String> pageTexts,
      List<OutlineEntry> entries,
      DocumentProperties info,
      int scannedPages) {}

  /** Nesting of form XObjects followed when looking for an image on a page. */
  private static final int IMAGE_SEARCH_DEPTH = 3;

  record OutlineEntry(int level, String title, int pageIndex) {}

  @Override
  protected PdfContent read(DocumentFormatSource source) throws IOException {
    PdfReadBudget budget = PdfReadBudget.of(limits);
    try (PDDocument doc = PdfLoading.load(source.file(), budget)) {
      List<PDPage> pages = PdfLoading.pages(doc, limits.maxPdfPages());
      List<String> pageTexts = new ArrayList<>(pages.size());
      int scannedPages = 0;
      for (PDPage page : pages) {
        String text = PdfPageText.extract(doc, page, budget);
        pageTexts.add(text);
        if (text.isBlank() && carriesImage(ownResources(page), IMAGE_SEARCH_DEPTH)) {
          scannedPages++;
        }
      }
      return new PdfContent(
          pageTexts, flattenOutline(doc, pageIndexes(pages)), infoProperties(doc), scannedPages);
    } finally {
      budget.reportBrokenOperators();
    }
  }

  @Override
  protected DocumentFormatResult chunks(DocumentFormatSource source, PdfContent content) {
    if (content.pageTexts().stream().allMatch(String::isBlank)
        || content.scannedPages() * 2 > content.pageTexts().size()) {
      return DocumentFormatResult.noExtractableText();
    }
    return content.entries().isEmpty()
        ? chunkByPage(content.pageTexts())
        : chunkByOutline(content.pageTexts(), content.entries());
  }

  /**
   * The Info dictionary's Title/CreationDate/ModDate, the first top-level outline entry as the
   * first heading (ADR-0024) and the first page's text as both title line and head text - the head
   * area is the only place a title line or an anchored date is read from.
   */
  @Override
  protected DocumentProperties properties(PdfContent content) {
    String firstHeading =
        content.entries().stream()
            .filter(entry -> entry.level() == 1)
            .map(OutlineEntry::title)
            .findFirst()
            .orElse(null);
    String firstPageText = content.pageTexts().isEmpty() ? null : content.pageTexts().getFirst();
    return content
        .info()
        .withFirstHeading(firstHeading)
        .withTitleLine(DocumentTitleLine.of(firstPageText))
        .withHeadText(firstPageText);
  }

  /**
   * Extracts the first page alone: the head area is the only page a title line is read from, so the
   * Bestandslauf does not pay for the whole document's text.
   */
  @Override
  protected DocumentProperties declaredProperties(DocumentFormatSource source) throws IOException {
    PdfReadBudget budget = PdfReadBudget.of(limits);
    try (PDDocument doc = PdfLoading.load(source.file(), budget)) {
      List<PDPage> pages = PdfLoading.pages(doc, limits.maxPdfPages());
      List<String> firstPage =
          pages.isEmpty() ? List.of() : List.of(PdfPageText.extract(doc, pages.getFirst(), budget));
      return properties(
          new PdfContent(
              firstPage, flattenOutline(doc, pageIndexes(pages)), infoProperties(doc), 0));
    } finally {
      budget.reportBrokenOperators();
    }
  }

  /**
   * The position of every page dictionary in {@code pages}, its first one where the tree lists it
   * more than once.
   */
  private static Map<COSDictionary, Integer> pageIndexes(List<PDPage> pages) {
    Map<COSDictionary, Integer> indexes = new IdentityHashMap<>();
    for (int i = 0; i < pages.size(); i++) {
      indexes.putIfAbsent(pages.get(i).getCOSObject(), i);
    }
    return indexes;
  }

  private static DocumentProperties infoProperties(PDDocument doc) {
    PDDocumentInformation info = doc.getDocumentInformation();
    if (info == null) {
      return DocumentProperties.EMPTY;
    }
    return DocumentProperties.builder()
        .title(info.getTitle())
        .createdAt(DocumentProperties.toLocalDate(info.getCreationDate()))
        .modifiedAt(DocumentProperties.toLocalDate(info.getModificationDate()))
        .build();
  }

  private static List<OutlineEntry> flattenOutline(
      PDDocument doc, Map<COSDictionary, Integer> pageIndexes) {
    PDDocumentOutline outline = doc.getDocumentCatalog().getDocumentOutline();
    if (outline == null) {
      return List.of();
    }
    List<OutlineEntry> entries = new ArrayList<>();
    Set<COSDictionary> visited = Collections.newSetFromMap(new IdentityHashMap<>());
    visited.add(outline.getCOSObject());
    collectOutline(doc, pageIndexes, outline, 1, entries, visited);
    // A pre-order walk of the catalog is not guaranteed to be monotonic in page number for every
    // pathological document; a stable sort on page index restores that order (needed by
    // HeadingSectionSplitter's section algorithm) while keeping same-page entries in their
    // original, parent-before-child order.
    entries.sort(Comparator.comparingInt(OutlineEntry::pageIndex));
    return entries;
  }

  /**
   * Pre-order walk of the outline tree. The catalog is untrusted: {@code /First} and {@code /Next}
   * may point back to an item already seen, so every item is visited at most once (by identity of
   * its dictionary), at most {@link #MAX_OUTLINE_DEPTH} levels deep and at most {@link
   * #MAX_OUTLINE_ITEMS} items in total. A cycle or a cut-off ends that branch; the entries found so
   * far stand, so the document is still read along its outline.
   */
  private static void collectOutline(
      PDDocument doc,
      Map<COSDictionary, Integer> pageIndexes,
      PDOutlineNode node,
      int level,
      List<OutlineEntry> out,
      Set<COSDictionary> visited) {
    if (level > MAX_OUTLINE_DEPTH) {
      return;
    }
    for (PDOutlineItem item = node.getFirstChild();
        item != null && visited.size() <= MAX_OUTLINE_ITEMS && visited.add(item.getCOSObject());
        item = item.getNextSibling()) {
      Integer pageIndex = resolvePageIndex(doc, pageIndexes, item);
      String title = item.getTitle();
      if (pageIndex != null && title != null && !title.isBlank()) {
        out.add(new OutlineEntry(level, title.strip(), pageIndex));
      }
      collectOutline(doc, pageIndexes, item, level + 1, out, visited);
    }
  }

  private static Integer resolvePageIndex(
      PDDocument doc, Map<COSDictionary, Integer> pageIndexes, PDOutlineItem item) {
    try {
      PDPage page = item.findDestinationPage(doc);
      return page == null ? null : pageIndexes.get(page.getCOSObject());
    } catch (IOException e) {
      return null;
    }
  }

  private DocumentFormatResult chunkByOutline(List<String> pageTexts, List<OutlineEntry> entries) {
    List<HeadingSectionSplitter.Event> events = new ArrayList<>();
    int firstStart = entries.get(0).pageIndex();
    if (firstStart > 0) {
      String preamble = pageRangeText(pageTexts, 0, firstStart);
      if (!preamble.isBlank()) {
        events.add(new HeadingSectionSplitter.Paragraph(preamble.strip()));
      }
    }
    int i = 0;
    while (i < entries.size()) {
      int page = entries.get(i).pageIndex();
      int runEnd = i;
      while (runEnd + 1 < entries.size() && entries.get(runEnd + 1).pageIndex() == page) {
        runEnd++;
      }
      List<OutlineEntry> run = entries.subList(i, runEnd + 1);
      int rangeEnd =
          runEnd + 1 < entries.size() ? entries.get(runEnd + 1).pageIndex() : pageTexts.size();
      String rangeText = pageRangeText(pageTexts, page, rangeEnd);
      Attribution attribution = splitAmongSiblingTitles(rangeText, run);
      if (!attribution.head().isBlank()) {
        // Text before the run's first title belongs to whichever section is still open when
        // this run starts - the preamble (first run) or the previous run's last entry. Added
        // before this run's own Heading events, so HeadingSectionSplitter#chunk folds it into
        // that still-open section rather than dropping it.
        events.add(new HeadingSectionSplitter.Paragraph(attribution.head().strip()));
      }
      for (int k = 0; k < run.size(); k++) {
        OutlineEntry entry = run.get(k);
        events.add(new HeadingSectionSplitter.Heading(entry.level(), entry.title()));
        String body = attribution.bodies().get(k);
        if (!body.isBlank()) {
          events.add(new HeadingSectionSplitter.Paragraph(body.strip()));
        }
      }
      i = runEnd + 1;
    }
    // No cap on the cutting level - see this class's own Javadoc for why the PDF catalog is
    // trusted at every nesting depth, unlike Markdown/DOCX.
    List<Document> chunks = splitter.chunk(events, Integer.MAX_VALUE);
    if (chunks.isEmpty()) {
      return DocumentFormatResult.noExtractableText();
    }
    PdfPageLocator.forPages(pageTexts).addPages(chunks);
    return DocumentFormatResult.chunked(chunks);
  }

  /**
   * @param head the text before the run's first entry's title, in document order - see {@link
   *     #chunkByOutline}'s own use of it. Empty when the run's first title sits at the very start
   *     of {@code rangeText}, or when the fallback below applies.
   * @param bodies one entry per {@code run} entry, its own text between its title and the next
   *     one's (or the range's end for the last entry).
   */
  private record Attribution(String head, List<String> bodies) {}

  /**
   * Splits {@code rangeText} among the entries of {@code run} and the run's head by locating each
   * title in order, also for a single entry. If any title is not found verbatim, the whole range
   * goes to the last entry without head.
   */
  private static Attribution splitAmongSiblingTitles(String rangeText, List<OutlineEntry> run) {
    List<Integer> starts = new ArrayList<>(run.size());
    int searchFrom = 0;
    for (OutlineEntry entry : run) {
      int index = rangeText.indexOf(entry.title(), searchFrom);
      if (index < 0) {
        List<String> fallbackBodies = new ArrayList<>(run.size());
        for (int i = 0; i < run.size() - 1; i++) {
          fallbackBodies.add("");
        }
        fallbackBodies.add(rangeText);
        return new Attribution("", fallbackBodies);
      }
      starts.add(index);
      searchFrom = index + entry.title().length();
    }
    String head = rangeText.substring(0, starts.get(0));
    List<String> bodies = new ArrayList<>(run.size());
    for (int i = 0; i < run.size(); i++) {
      int bodyStart = starts.get(i) + run.get(i).title().length();
      int bodyEnd = i + 1 < run.size() ? starts.get(i + 1) : rangeText.length();
      bodies.add(rangeText.substring(bodyStart, Math.max(bodyStart, bodyEnd)));
    }
    return new Attribution(head, bodies);
  }

  private DocumentFormatResult chunkByPage(List<String> pageTexts) {
    List<Document> chunks = new ArrayList<>();
    for (int i = 0; i < pageTexts.size(); i++) {
      String text = pageTexts.get(i);
      if (text.isBlank()) {
        continue;
      }
      Map<String, Object> metadata = new HashMap<>();
      metadata.put(ChunkMetadataKeys.LOCATION_METADATA_KEY, "S. " + (i + 1));
      ChunkAnchors.write(metadata, ChunkAnchor.EMPTY.withPages(i + 1, i + 1));
      chunks.addAll(splitter.boundedChunks(null, text.strip(), metadata));
    }
    if (chunks.isEmpty()) {
      return DocumentFormatResult.noExtractableText();
    }
    return DocumentFormatResult.chunked(chunks);
  }

  /**
   * The resources the page itself names, not those inherited from the page tree: a logo shared by
   * every page must not make an empty separator page count as scanned.
   */
  private static PDResources ownResources(PDPage page) {
    COSDictionary own = page.getCOSObject().getCOSDictionary(COSName.RESOURCES);
    return own == null ? null : new PDResources(own);
  }

  /**
   * Whether {@code resources} name an image, directly or inside a form up to {@code depth} deep; an
   * XObject that cannot be read counts as none, as it does for the text extraction.
   */
  private static boolean carriesImage(PDResources resources, int depth) {
    if (resources == null || depth == 0) {
      return false;
    }
    for (COSName name : resources.getXObjectNames()) {
      PDXObject object;
      try {
        object = resources.getXObject(name);
      } catch (IOException | RuntimeException e) {
        continue;
      }
      if (object instanceof PDImageXObject) {
        return true;
      }
      if (object instanceof PDFormXObject form && carriesImage(form.getResources(), depth - 1)) {
        return true;
      }
    }
    return false;
  }

  /**
   * @param startPageIndex inclusive, 0-based. @param endPageIndexExclusive exclusive, 0-based.
   */
  private static String pageRangeText(
      List<String> pageTexts, int startPageIndex, int endPageIndexExclusive) {
    if (endPageIndexExclusive <= startPageIndex) {
      return "";
    }
    return String.join("", pageTexts.subList(startPageIndex, endPageIndexExclusive));
  }
}
