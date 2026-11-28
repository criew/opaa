package io.opaa.format.chunk;

import com.knuddels.jtokkit.Encodings;
import com.knuddels.jtokkit.api.Encoding;
import com.knuddels.jtokkit.api.EncodingType;
import com.knuddels.jtokkit.api.IntArrayList;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.ai.document.Document;
import org.springframework.ai.transformer.splitter.TextSplitter;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;

/**
 * {@link TokenTextSplitter} with overlap: every chunk after the first is prefixed with the last
 * {@code overlapTokens} tokens of its predecessor, counted in {@link EncodingType#CL100K_BASE} like
 * {@code chunkSize}.
 */
class OverlappingTokenTextSplitter extends TextSplitter {

  private static final Encoding ENCODING =
      Encodings.newLazyEncodingRegistry().getEncoding(EncodingType.CL100K_BASE);

  private final TokenTextSplitter delegate;
  private final int overlapTokens;

  OverlappingTokenTextSplitter(TokenTextSplitter delegate, int overlapTokens) {
    this.delegate = delegate;
    this.overlapTokens = overlapTokens;
  }

  /** Characters of a chunk's own (un-prefixed) text used to find it again in the source text. */
  private static final int PROBE_LENGTH = 80;

  /**
   * Splits and stamps each chunk with {@link ChunkMetadataKeys#LOCATION_METADATA_KEY} and its
   * anchor (overlap marked as lead), located from the chunk's own text without overlap; page-break
   * markers are stripped afterwards. A chunk not found again carries no location.
   */
  @Override
  public List<Document> apply(List<Document> documents) {
    List<Document> result = new ArrayList<>();
    for (Document document : documents) {
      String text = document.getText() == null ? "" : document.getText();
      ChunkLocationResolver resolver = ChunkLocationResolver.forText(text);
      List<String> originals = delegateSplit(text);
      List<String> chunks = overlap(originals);
      int searchFrom = 0;
      for (int i = 0; i < chunks.size(); i++) {
        Map<String, Object> metadata = new HashMap<>(document.getMetadata());
        String original = originals.get(i);
        String chunk = stripPageBreaks(chunks.get(i));
        int start = locateChunk(text, original, searchFrom);
        if (start >= 0) {
          searchFrom = start + 1;
          String location = resolver.locate(start, start + original.length());
          if (location != null) {
            metadata.put(ChunkMetadataKeys.LOCATION_METADATA_KEY, location);
          }
          ChunkAnchors.write(metadata, resolver.anchor(start, start + original.length()));
        }
        // The overlap carried over from the predecessor is that chunk's passage, not this one's.
        String own = stripPageBreaks(original);
        if (chunk.length() > own.length() && chunk.endsWith(own)) {
          ChunkAnchors.markLead(metadata, chunk.substring(0, chunk.length() - own.length()));
        }
        result.add(new Document(chunk, metadata));
      }
    }
    return result;
  }

  private static int locateChunk(String text, String chunk, int searchFrom) {
    String probe = chunk.length() > PROBE_LENGTH ? chunk.substring(0, PROBE_LENGTH) : chunk;
    if (probe.isBlank()) {
      return -1;
    }
    int found = text.indexOf(probe, searchFrom);
    return found >= 0 ? found : text.indexOf(probe);
  }

  private static String stripPageBreaks(String chunk) {
    return chunk.indexOf(ChunkLocationResolver.PAGE_BREAK) < 0
        ? chunk
        : chunk.replace(ChunkLocationResolver.PAGE_BREAK, '\n');
  }

  @Override
  protected List<String> splitText(String text) {
    return overlap(delegateSplit(text));
  }

  private List<String> overlap(List<String> chunks) {
    if (overlapTokens <= 0 || chunks.size() < 2) {
      return chunks;
    }

    List<String> overlapped = new ArrayList<>(chunks.size());
    overlapped.add(chunks.getFirst());
    for (int i = 1; i < chunks.size(); i++) {
      // Derived from the *original* predecessor, not from the already-prefixed one, so the overlap
      // window stays exactly overlapTokens wide instead of accumulating across the document.
      String carriedOver = trailingTokens(chunks.get(i - 1));
      overlapped.add(carriedOver.isEmpty() ? chunks.get(i) : carriedOver + " " + chunks.get(i));
    }
    return overlapped;
  }

  /**
   * {@code TokenTextSplitter#splitText} is {@code protected} and this class is not a subclass of
   * it, so the split is driven through the public {@link TextSplitter#split(Document)} entry point.
   * The throwaway {@link Document} carries no metadata — the real metadata is merged by the
   * surrounding {@link TextSplitter} once this method returns.
   */
  private List<String> delegateSplit(String text) {
    return delegate.split(new Document(text)).stream().map(Document::getText).toList();
  }

  private String trailingTokens(String previousChunk) {
    IntArrayList tokens = ENCODING.encode(previousChunk);
    int from = Math.max(0, tokens.size() - overlapTokens);
    var tail = new IntArrayList(tokens.size() - from);
    for (int i = from; i < tokens.size(); i++) {
      tail.add(tokens.get(i));
    }
    return ENCODING.decode(tail).trim();
  }
}
