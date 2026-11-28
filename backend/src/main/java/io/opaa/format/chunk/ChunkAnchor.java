package io.opaa.format.chunk;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Machine-readable position of a chunk in its original: structural unit (pages, heading path, slide,
 * sheet/rows, thread message; 1-based, ranges inclusive) and two excerpts ({@code quoteStart}, up to
 * {@link ChunkAnchors#QUOTE_LENGTH}, on every chunk with text; {@code quoteEnd}). All optional. Stored
 * sparse under {@link ChunkMetadataKeys#ANCHOR_METADATA_KEY}; {@code regions} (normalized, top-left)
 * and {@code textOrigin} only from text recognition.
 */
public record ChunkAnchor(
    Integer pageFrom,
    Integer pageTo,
    List<String> path,
    Integer slide,
    String sheet,
    Long rowFrom,
    Long rowTo,
    Integer message,
    String quoteStart,
    String quoteEnd,
    List<Region> regions,
    TextOrigin textOrigin) {

  public static final ChunkAnchor EMPTY =
      new ChunkAnchor(null, null, null, null, null, null, null, null, null, null, null, null);

  public ChunkAnchor {
    path = path == null || path.isEmpty() ? null : List.copyOf(path);
    regions = regions == null || regions.isEmpty() ? null : List.copyOf(regions);
  }

  /**
   * One frame on one page, as fractions of the page's width and height, origin top left: a viewer
   * draws it at any resolution.
   *
   * @param page 1-based page number
   */
  public record Region(int page, double x, double y, double width, double height) {

    Map<String, Object> toMetadata() {
      Map<String, Object> map = new LinkedHashMap<>();
      map.put("page", page);
      map.put("x", x);
      map.put("y", y);
      map.put("width", width);
      map.put("height", height);
      return map;
    }

    static Region fromMetadata(Object value) {
      if (!(value instanceof Map<?, ?> map)
          || !(map.get("page") instanceof Number page)
          || !(map.get("x") instanceof Number x)
          || !(map.get("y") instanceof Number y)
          || !(map.get("width") instanceof Number width)
          || !(map.get("height") instanceof Number height)) {
        return null;
      }
      return new Region(
          page.intValue(),
          x.doubleValue(),
          y.doubleValue(),
          width.doubleValue(),
          height.doubleValue());
    }
  }

  /**
   * The text of the chunk was read by text recognition (OCR), so it may differ from the wording of
   * the original.
   *
   * @param connectionType how the recognising service was connected ({@code DOCLING_SERVE} or
   *     {@code OPENAI_VISION})
   */
  public record TextOrigin(String connectionType) {}

  public ChunkAnchor withPages(int from, int to) {
    return new ChunkAnchor(
        from,
        to,
        path,
        slide,
        sheet,
        rowFrom,
        rowTo,
        message,
        quoteStart,
        quoteEnd,
        regions,
        textOrigin);
  }

  public ChunkAnchor withPath(List<String> path) {
    return new ChunkAnchor(
        pageFrom,
        pageTo,
        path,
        slide,
        sheet,
        rowFrom,
        rowTo,
        message,
        quoteStart,
        quoteEnd,
        regions,
        textOrigin);
  }

  public ChunkAnchor withSlide(int slide) {
    return new ChunkAnchor(
        pageFrom,
        pageTo,
        path,
        slide,
        sheet,
        rowFrom,
        rowTo,
        message,
        quoteStart,
        quoteEnd,
        regions,
        textOrigin);
  }

  public ChunkAnchor withRows(String sheet, long from, long to) {
    return new ChunkAnchor(
        pageFrom,
        pageTo,
        path,
        slide,
        sheet,
        from,
        to,
        message,
        quoteStart,
        quoteEnd,
        regions,
        textOrigin);
  }

  public ChunkAnchor withMessage(int message) {
    return new ChunkAnchor(
        pageFrom,
        pageTo,
        path,
        slide,
        sheet,
        rowFrom,
        rowTo,
        message,
        quoteStart,
        quoteEnd,
        regions,
        textOrigin);
  }

  public ChunkAnchor withQuotes(String quoteStart, String quoteEnd) {
    return new ChunkAnchor(
        pageFrom,
        pageTo,
        path,
        slide,
        sheet,
        rowFrom,
        rowTo,
        message,
        quoteStart,
        quoteEnd,
        regions,
        textOrigin);
  }

  public ChunkAnchor withRegions(List<Region> regions) {
    return new ChunkAnchor(
        pageFrom,
        pageTo,
        path,
        slide,
        sheet,
        rowFrom,
        rowTo,
        message,
        quoteStart,
        quoteEnd,
        regions,
        textOrigin);
  }

  public ChunkAnchor withTextOrigin(TextOrigin textOrigin) {
    return new ChunkAnchor(
        pageFrom,
        pageTo,
        path,
        slide,
        sheet,
        rowFrom,
        rowTo,
        message,
        quoteStart,
        quoteEnd,
        regions,
        textOrigin);
  }

  public boolean isEmpty() {
    return equals(EMPTY);
  }

  /** The sparse map stored on a chunk: only the components that are set. */
  public Map<String, Object> toMetadata() {
    Map<String, Object> map = new LinkedHashMap<>();
    putIfSet(map, "pageFrom", pageFrom);
    putIfSet(map, "pageTo", pageTo);
    putIfSet(map, "path", path);
    putIfSet(map, "slide", slide);
    putIfSet(map, "sheet", sheet);
    putIfSet(map, "rowFrom", rowFrom);
    putIfSet(map, "rowTo", rowTo);
    putIfSet(map, "message", message);
    putIfSet(map, "quoteStart", quoteStart);
    putIfSet(map, "quoteEnd", quoteEnd);
    if (regions != null) {
      map.put("regions", regions.stream().map(Region::toMetadata).toList());
    }
    if (textOrigin != null) {
      map.put("textOrigin", Map.of("connectionType", textOrigin.connectionType()));
    }
    return map;
  }

  /**
   * The anchor a stored metadata value describes - the map {@link #toMetadata} wrote, read back
   * from JSON, where numbers may come back as any {@link Number}. {@link #EMPTY} for anything else.
   */
  public static ChunkAnchor fromMetadata(Object value) {
    if (!(value instanceof Map<?, ?> map)) {
      return EMPTY;
    }
    return new ChunkAnchor(
        intOf(map.get("pageFrom")),
        intOf(map.get("pageTo")),
        stringsOf(map.get("path")),
        intOf(map.get("slide")),
        stringOf(map.get("sheet")),
        longOf(map.get("rowFrom")),
        longOf(map.get("rowTo")),
        intOf(map.get("message")),
        stringOf(map.get("quoteStart")),
        stringOf(map.get("quoteEnd")),
        regionsOf(map.get("regions")),
        textOriginOf(map.get("textOrigin")));
  }

  private static List<Region> regionsOf(Object value) {
    if (!(value instanceof List<?> list)) {
      return null;
    }
    List<Region> regions = new ArrayList<>(list.size());
    for (Object entry : list) {
      Region region = Region.fromMetadata(entry);
      if (region != null) {
        regions.add(region);
      }
    }
    return regions;
  }

  private static TextOrigin textOriginOf(Object value) {
    return value instanceof Map<?, ?> map
            && stringOf(map.get("connectionType")) instanceof String type
        ? new TextOrigin(type)
        : null;
  }

  private static void putIfSet(Map<String, Object> map, String key, Object value) {
    if (value != null) {
      map.put(key, value);
    }
  }

  private static Integer intOf(Object value) {
    return value instanceof Number number ? number.intValue() : null;
  }

  private static Long longOf(Object value) {
    return value instanceof Number number ? number.longValue() : null;
  }

  private static String stringOf(Object value) {
    return value instanceof String text && !text.isEmpty() ? text : null;
  }

  private static List<String> stringsOf(Object value) {
    if (!(value instanceof List<?> list)) {
      return null;
    }
    List<String> strings = new ArrayList<>(list.size());
    for (Object entry : list) {
      if (entry instanceof String text) {
        strings.add(text);
      }
    }
    return strings;
  }
}
