package io.opaa.format.shared;

import io.opaa.format.chunk.ChunkAnchor;
import io.opaa.format.chunk.ChunkAnchors;
import io.opaa.format.chunk.ChunkMetadataKeys;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.TreeMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;

/**
 * Cuts heading/paragraph events into chunks along the heading path. Never drops text: oversized
 * blocks are split by {@link BoundarySplitter} under the same heading and Fundort; small sibling
 * sections below {@link #SMALL_SECTION_CHAR_LIMIT} are combined ({@link #chunk}). Headings deeper
 * than the caller's cutting level fold into the current section.
 */
public final class HeadingSectionSplitter {

  private static final Logger log = LoggerFactory.getLogger(HeadingSectionSplitter.class);

  /**
   * Default target size in characters a section's body text is grouped into before another chunk
   * starts. <b>Gesetzt, nicht gemessen</b> (the format chapter of the Handbuch).
   */
  public static final int DEFAULT_SOFT_CHUNK_CHAR_LIMIT = 4_000;

  /**
   * Smallest target size accepted: well above {@link #SMALL_SECTION_CHAR_LIMIT}, so a combined run
   * of tiny sections still holds several of them.
   */
  public static final int MIN_SOFT_CHUNK_CHAR_LIMIT = 500;

  /**
   * Ceiling of every chunk text, reached only where a heading line or a unit's leading context is
   * itself too long for the target size. Even at two characters per token - dense numbers and file
   * references - 8,000 characters stay well inside the embedding step's token budget (7,372 tokens
   * of Spring AI's default {@code TokenCountBatchingStrategy}). Also the largest target size
   * accepted.
   */
  public static final int HARD_CHUNK_CHAR_LIMIT = 8_000;

  /**
   * A section whose own title and body together stay below this many characters is a tiny chunk and
   * combined with its tiny neighbours. <b>Gemessen</b> against the verwaltung domain (the format
   * chapter of the Handbuch): at 500 a single § was no longer retrievable on its own. Absolute, not
   * a share of the target size: it describes a single §, not the chunk.
   */
  public static final int SMALL_SECTION_CHAR_LIMIT = 200;

  /** The smallest body {@link #bodyBudget} cuts a unit into rather than leaving the hard cut. */
  private static final int MIN_BODY_CHARS = 200;

  /**
   * What a chunk cut before the target size was recorded counts as: until then the target size was
   * fixed at {@link #DEFAULT_SOFT_CHUNK_CHAR_LIMIT}.
   */
  public static final String UNRECORDED_CHUNKING_FINGERPRINT =
      fingerprintOf(DEFAULT_SOFT_CHUNK_CHAR_LIMIT);

  private final int softChunkCharLimit;

  /**
   * @param softChunkCharLimit the target size in characters, between {@link
   *     #MIN_SOFT_CHUNK_CHAR_LIMIT} and {@link #HARD_CHUNK_CHAR_LIMIT}
   */
  public HeadingSectionSplitter(int softChunkCharLimit) {
    if (softChunkCharLimit < MIN_SOFT_CHUNK_CHAR_LIMIT
        || softChunkCharLimit > HARD_CHUNK_CHAR_LIMIT) {
      throw new IllegalArgumentException(
          "softChunkCharLimit must be between "
              + MIN_SOFT_CHUNK_CHAR_LIMIT
              + " and "
              + HARD_CHUNK_CHAR_LIMIT
              + ", got "
              + softChunkCharLimit);
    }
    this.softChunkCharLimit = softChunkCharLimit;
  }

  /**
   * The longest unit context {@link #boundedChunks} repeats, the ellipsis included: half the target
   * size, at least {@link RepeatedContext#MAX_LENGTH}. Next to the body {@link #bodyBudget} leaves,
   * the context then takes no more of a chunk than the body does.
   */
  public int contextLimit() {
    return Math.max(RepeatedContext.MAX_LENGTH, softChunkCharLimit / 2);
  }

  /** The target size in characters every cut and every combination aims at. */
  public int softChunkCharLimit() {
    return softChunkCharLimit;
  }

  /**
   * The {@link io.opaa.format.DocumentFormat#chunkingFingerprint()} of every format on this cut:
   * the target size is its only setting, so the fingerprint changes exactly when the cut can.
   */
  public String chunkingFingerprint() {
    return fingerprintOf(softChunkCharLimit);
  }

  private static String fingerprintOf(int softChunkCharLimit) {
    return "target-characters=" + softChunkCharLimit;
  }

  public sealed interface Event {}

  /** Opens a new section at {@code level}, closing every open heading of level {@code >= level}. */
  public record Heading(int level, String title) implements Event {}

  /** A block of body text belonging to the section currently open. */
  public record Paragraph(String text) implements Event {}

  /**
   * The first level-1 heading of {@code events}, or {@code null} when there is none - the format's
   * own first heading (ADR-0024), which may sit anywhere in the document and is therefore not its
   * title line.
   */
  public static String firstTopLevelHeading(List<Event> events) {
    for (Event event : events) {
      if (event instanceof Heading heading && heading.level() == 1 && !heading.title().isBlank()) {
        return heading.title();
      }
    }
    return null;
  }

  /**
   * One heading of the path in effect, told apart from an equally named sibling by the position of
   * its event.
   */
  private record PathEntry(String title, int position) {}

  /**
   * A section after the budgeted split: {@code bodies} holds one entry per part, none for a section
   * that is nothing but its own heading. {@code titled} is false for text under a heading without a
   * title, whose {@code path} is therefore its ancestors' path.
   */
  private record Section(List<PathEntry> path, List<String> bodies, boolean titled) {

    /**
     * Below {@link #SMALL_SECTION_CHAR_LIMIT} with its own title and body - the ancestors' titles
     * repeat in every section below them - and under a heading of its own.
     */
    boolean tiny() {
      if (!titled || path.isEmpty() || bodies.size() > 1) {
        return false;
      }
      int body = bodies.isEmpty() ? 0 : bodies.getFirst().length();
      return path.getLast().title().length() + body < SMALL_SECTION_CHAR_LIMIT;
    }
  }

  /**
   * One section per cutting heading; runs of tiny siblings ({@link Section#tiny}) under one parent,
   * optionally led by its tiny intro, are combined up to {@link #softChunkCharLimit() target size}
   * under the parent's path, member titles inline. Regular and top-level sections are never
   * combined.
   *
   * @param maxCuttingLevel the deepest heading level that still opens a new chunk
   */
  public List<Document> chunk(List<Event> events, int maxCuttingLevel) {
    List<Section> sections = new ArrayList<>();
    NavigableMap<Integer, PathEntry> headingPath = new TreeMap<>();
    List<String> blocks = new ArrayList<>();
    boolean titled = true;
    for (int position = 0; position < events.size(); position++) {
      Event event = events.get(position);
      if (event instanceof Heading heading && heading.level() <= maxCuttingLevel) {
        closeSection(sections, blocks, headingPath, titled, heading.level());
        blocks = new ArrayList<>();
        titled = !heading.title().isBlank();
        // A heading of level n closes every open heading of level >= n, exactly as an outline
        // reads.
        headingPath.tailMap(heading.level(), true).clear();
        if (titled) {
          headingPath.put(heading.level(), new PathEntry(heading.title().strip(), position));
        }
        continue;
      }
      String text = event instanceof Heading heading ? heading.title() : ((Paragraph) event).text();
      if (text != null && !text.isBlank()) {
        blocks.add(text.strip());
      }
    }
    closeSection(sections, blocks, headingPath, titled, null);
    return combined(sections);
  }

  /**
   * Adds the section {@code blocks} form under {@code headingPath}, if any.
   *
   * @param closingLevel level of the closing heading, {@code null} at input end; a body-less
   *     section closed by a deeper heading is dropped, otherwise it becomes a heading-only chunk
   */
  private void closeSection(
      List<Section> sections,
      List<String> blocks,
      NavigableMap<Integer, PathEntry> headingPath,
      boolean titled,
      Integer closingLevel) {
    if (blocks.isEmpty() && headingPath.isEmpty()) {
      return;
    }
    boolean closedByADeeperHeading =
        closingLevel != null && !headingPath.isEmpty() && closingLevel > headingPath.lastKey();
    if (blocks.isEmpty() && closedByADeeperHeading) {
      return;
    }
    sections.add(
        new Section(List.copyOf(headingPath.values()), splitIntoBudgetedChunks(blocks), titled));
  }

  private List<Document> combined(List<Section> sections) {
    List<Document> chunks = new ArrayList<>();
    int start = 0;
    while (start < sections.size()) {
      Section first = sections.get(start);
      List<PathEntry> common = first.path();
      int end = start + 1;
      if (first.tiny()) {
        List<PathEntry> parent = null;
        int combinedLength = 0;
        while (end < sections.size()) {
          Section next = sections.get(end);
          if (!next.tiny()) {
            break;
          }
          List<PathEntry> nextParent = parentOf(next.path());
          // The second member fixes the parent: the first is that parent's introduction or a
          // sibling under it. Every further member must be a child of the same parent.
          List<PathEntry> candidate = parent;
          if (candidate == null) {
            boolean introduction = nextParent.equals(first.path());
            boolean sibling = !nextParent.isEmpty() && nextParent.equals(parentOf(first.path()));
            candidate = introduction || sibling ? nextParent : null;
          }
          if (candidate == null || !nextParent.equals(candidate)) {
            break;
          }
          // counted member by member, so a long run of tiny sections stays linear
          int length =
              parent == null
                  ? combinedText(candidate, sections.subList(start, end + 1)).length()
                  : combinedLength + memberLength(candidate, next);
          if (length > softChunkCharLimit) {
            break;
          }
          combinedLength = length;
          parent = candidate;
          common = parent;
          end++;
        }
      }
      if (end == start + 1) {
        chunks.addAll(sectionChunks(first));
      } else {
        chunks.add(
            new Document(
                combinedText(common, sections.subList(start, end)), locationMetadata(common)));
      }
      start = end;
    }
    return chunks;
  }

  private static List<Document> sectionChunks(Section section) {
    String headingLine = section.path().isEmpty() ? null : headingLine(section.path());
    // A section that is nothing but its own heading still becomes a one-line chunk - otherwise
    // a heading-only section would look like NO_EXTRACTABLE_TEXT even though its heading is
    // real, searchable content.
    List<String> bodies = section.bodies().isEmpty() ? List.of("") : section.bodies();
    Map<String, Object> metadata = locationMetadata(section.path());
    List<Document> chunks = new ArrayList<>();
    for (String body : bodies) {
      String text =
          headingLine == null ? body : body.isEmpty() ? headingLine : headingLine + "\n\n" + body;
      chunks.addAll(withinCeiling(text, metadata));
    }
    return chunks;
  }

  /** The common heading line, then each member's own headings below it and its text. */
  private static String combinedText(List<PathEntry> common, List<Section> members) {
    StringBuilder text = new StringBuilder(headingLine(common));
    for (Section member : members) {
      String ownHeadings = headingLine(member.path().subList(common.size(), member.path().size()));
      String body = member.bodies().isEmpty() ? "" : member.bodies().getFirst();
      for (String part : List.of(ownHeadings, body)) {
        if (!part.isEmpty()) {
          text.append("\n\n").append(part);
        }
      }
    }
    return text.toString();
  }

  /** What {@code member} adds to {@link #combinedText} under {@code common}. */
  private static int memberLength(List<PathEntry> common, Section member) {
    String ownHeadings = headingLine(member.path().subList(common.size(), member.path().size()));
    String body = member.bodies().isEmpty() ? "" : member.bodies().getFirst();
    int length = 0;
    for (String part : List.of(ownHeadings, body)) {
      if (!part.isEmpty()) {
        length += 2 + part.length();
      }
    }
    return length;
  }

  private static List<PathEntry> parentOf(List<PathEntry> path) {
    return path.isEmpty() ? path : path.subList(0, path.size() - 1);
  }

  /** The titles of {@code path} joined, cut to {@link RepeatedContext#MAX_LENGTH}. */
  private static String headingLine(List<PathEntry> path) {
    int limit = RepeatedContext.MAX_LENGTH;
    StringBuilder line = new StringBuilder();
    for (PathEntry entry : path) {
      if (line.length() > limit) {
        break;
      }
      if (!line.isEmpty()) {
        line.append(" › ");
      }
      line.append(entry.title(), 0, Math.min(entry.title().length(), limit));
    }
    return RepeatedContext.cut(line.toString(), limit);
  }

  /**
   * Fundort and anchor of a chunk under {@code path}: the heading line and the heading path with
   * every title cut to {@link RepeatedContext#MAX_LENGTH}, and the heading line the chunk text
   * opens with as the anchor's lead - it repeats the path, not the passage.
   */
  private static Map<String, Object> locationMetadata(List<PathEntry> path) {
    Map<String, Object> metadata = new HashMap<>();
    if (!path.isEmpty()) {
      String headingLine = headingLine(path);
      metadata.put(ChunkMetadataKeys.LOCATION_METADATA_KEY, "Abschn. " + headingLine);
      ChunkAnchors.write(
          metadata,
          ChunkAnchor.EMPTY.withPath(
              path.stream().map(entry -> RepeatedContext.cut(entry.title())).toList()));
      ChunkAnchors.markLead(metadata, headingLine + "\n\n");
    }
    return metadata;
  }

  private List<String> splitIntoBudgetedChunks(List<String> blocks) {
    List<String> result = new ArrayList<>();
    StringBuilder current = new StringBuilder();
    for (String block : withinSoftBudget(blocks)) {
      boolean wouldExceed =
          current.length() > 0 && current.length() + 2 + block.length() > softChunkCharLimit;
      if (wouldExceed) {
        result.add(current.toString());
        current.setLength(0);
      }
      if (current.length() > 0) {
        current.append("\n\n");
      }
      current.append(block);
    }
    if (current.length() > 0) {
      result.add(current.toString());
    }
    return result;
  }

  /** {@code blocks} with every block beyond the soft budget replaced by its parts. */
  private List<String> withinSoftBudget(List<String> blocks) {
    List<String> result = new ArrayList<>(blocks.size());
    for (String block : blocks) {
      if (block.length() <= softChunkCharLimit) {
        result.add(block);
      } else {
        result.addAll(BoundarySplitter.split(block, softChunkCharLimit));
      }
    }
    return result;
  }

  /** {@link #boundedChunks(String, String, String, Map)} with a blank line after the context. */
  public List<Document> boundedChunks(String context, String body, Map<String, Object> metadata) {
    return boundedChunks(context, "\n\n", body, metadata);
  }

  /**
   * Chunks of one unit (page, slide, row group): {@code context + separator + body} while within
   * target size, else {@code body} split by {@link BoundarySplitter} with {@code context}
   * (nullable, cut to {@link #contextLimit()}) repeated in front as anchor lead. Each chunk gets
   * its own {@code metadata} copy.
   */
  public List<Document> boundedChunks(
      String context, String separator, String body, Map<String, Object> metadata) {
    context = RepeatedContext.cut(context, contextLimit());
    boolean hasContext = context != null && !context.isEmpty();
    if (hasContext) {
      metadata = new HashMap<>(metadata);
      ChunkAnchors.markLead(metadata, context + separator);
    }
    String whole = !hasContext ? body : body.isEmpty() ? context : context + separator + body;
    if (whole.length() <= softChunkCharLimit || body.isBlank()) {
      return withinCeiling(whole, metadata);
    }
    int bodyLimit =
        hasContext ? bodyBudget(context.length() + separator.length()) : softChunkCharLimit;
    List<Document> chunks = new ArrayList<>();
    for (String part : BoundarySplitter.split(body, bodyLimit)) {
      chunks.addAll(withinCeiling(hasContext ? context + separator + part : part, metadata));
    }
    return chunks;
  }

  /**
   * Characters left for the body of a chunk that repeats {@code contextLength} characters of
   * context: the rest of {@link #softChunkCharLimit() target size}, at least half of it, and never
   * so much that context and body pass {@link #HARD_CHUNK_CHAR_LIMIT} - where the hard cut would
   * separate a part from its context. Only a context that alone nearly fills the hard limit leaves
   * that cut to {@link #withinCeiling}.
   */
  public int bodyBudget(int contextLength) {
    int target = Math.max(softChunkCharLimit - contextLength, softChunkCharLimit / 2);
    int room = HARD_CHUNK_CHAR_LIMIT - contextLength;
    return target <= room || room < MIN_BODY_CHARS ? target : room;
  }

  /**
   * One chunk for {@code text}, or - beyond {@link #HARD_CHUNK_CHAR_LIMIT} - one per part cut by
   * {@link BoundarySplitter}, in order, each with its own copy of {@code metadata}.
   */
  private static List<Document> withinCeiling(String text, Map<String, Object> metadata) {
    if (text.length() <= HARD_CHUNK_CHAR_LIMIT) {
      return List.of(new Document(text, new HashMap<>(metadata)));
    }
    List<String> parts = BoundarySplitter.split(text, HARD_CHUNK_CHAR_LIMIT);
    log.debug(
        "Split a chunk of {} characters into {} parts at the hard limit of {}",
        text.length(),
        parts.size(),
        HARD_CHUNK_CHAR_LIMIT);
    return parts.stream().map(part -> new Document(part, new HashMap<>(metadata))).toList();
  }
}
