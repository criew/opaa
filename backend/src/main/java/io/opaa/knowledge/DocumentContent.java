package io.opaa.knowledge;

import java.io.InputStream;
import java.nio.file.Path;

/**
 * The resolved original of an indexed document after every access, sourceType and traversal check.
 * Exactly one of {@code path} (operator-managed local file, left untouched) and {@code stream} (a
 * proxied remote body or re-extracted attachment bytes) is set. The caller closes {@code stream},
 * which releases the remote connection or temp files; {@code ResourceHttpMessageConverter} does so.
 */
public record DocumentContent(Path path, InputStream stream, String fileName, String contentType) {

  public DocumentContent {
    if ((path == null) == (stream == null)) {
      throw new IllegalArgumentException("Exactly one of path/stream must be set");
    }
  }

  /** A local, operator-managed original at {@code path} ({@code UPLOAD}/{@code FILESYSTEM}). */
  public DocumentContent(Path path, String fileName, String contentType) {
    this(path, null, fileName, contentType);
  }

  /**
   * A still-open stream served directly to the caller - the caller (here: {@code
   * DocumentController}) is responsible for closing {@code stream} once it has been written to the
   * response, or the request is aborted.
   */
  public static DocumentContent ofStream(InputStream stream, String fileName, String contentType) {
    return new DocumentContent(null, stream, fileName, contentType);
  }

  /** Whether this content is a live remote stream rather than a local file at {@link #path()}. */
  public boolean isStreamed() {
    return stream != null;
  }
}
