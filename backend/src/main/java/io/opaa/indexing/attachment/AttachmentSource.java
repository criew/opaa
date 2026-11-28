package io.opaa.indexing.attachment;

import java.net.http.HttpClient;
import java.nio.file.Path;
import java.util.function.Supplier;

/**
 * A source-agnostic description of one attachment for {@code AttachmentIndexer} to index (ADR-0022,
 * Entscheidung 8).
 */
public sealed interface AttachmentSource {

  /**
   * A remote attachment the indexer downloads itself, with the {@link HttpClient} and {@code
   * Authorization} header the caller picked for it ({@code RssFeedRunContext#authHeaderFor}).
   *
   * @param authHeader asked right before the download; answers {@code null} for none
   * @param requestDelayMs politeness delay before this download; {@code 0} for none
   */
  record Download(
      String url,
      String suggestedFileName,
      HttpClient httpClient,
      Supplier<String> authHeader,
      long requestDelayMs)
      implements AttachmentSource {}

  /**
   * An attachment already on disk (a Mail attachment, a Confluence download). The caller owns the
   * file and deletes it once {@code AttachmentIndexer#indexAll} returns.
   *
   * @param fileName display name for format detection, never identity
   * @param filePathIdentity the unique {@code file_path} it is stored under (ADR-0022, Entscheidung
   *     2)
   * @param remoteVersion the source's change marker, or {@code null} for a source without one
   */
  record LocalFile(Path file, String fileName, String filePathIdentity, String remoteVersion)
      implements AttachmentSource {

    /** A local file without a change marker of its own - the Mail case. */
    public LocalFile(Path file, String fileName, String filePathIdentity) {
      this(file, fileName, filePathIdentity, null);
    }
  }
}
