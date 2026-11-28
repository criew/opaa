package io.opaa.library;

import io.opaa.indexing.spi.ConnectorData;
import io.opaa.knowledge.SourceType;
import java.net.URI;
import java.util.UUID;

/**
 * What a caller hands in to list a source's offer before saving; {@code libraryId}'s stored
 * credentials may stand in under the same-origin rule ({@link SourceConnectionTestService}).
 *
 * @param connectionProfileId {@code null}: the library's current one, without library own address
 */
public record SourceBrowseRequest(
    SourceType sourceType,
    URI sourceUrl,
    String sourceCredentials,
    ConnectorData query,
    UUID libraryId,
    UUID connectionProfileId,
    boolean privateLibrary,
    UUID pendingConnectionId) {

  /** A listing without a pending source consent. */
  public SourceBrowseRequest(
      SourceType sourceType,
      URI sourceUrl,
      String sourceCredentials,
      ConnectorData query,
      UUID libraryId,
      UUID connectionProfileId,
      boolean privateLibrary) {
    this(
        sourceType,
        sourceUrl,
        sourceCredentials,
        query,
        libraryId,
        connectionProfileId,
        privateLibrary,
        null);
  }

  /** A listing towards a shared library. */
  public SourceBrowseRequest(
      SourceType sourceType,
      URI sourceUrl,
      String sourceCredentials,
      ConnectorData query,
      UUID libraryId,
      UUID connectionProfileId) {
    this(sourceType, sourceUrl, sourceCredentials, query, libraryId, connectionProfileId, false);
  }

  /** A request with its own address. */
  public SourceBrowseRequest(
      SourceType sourceType,
      URI sourceUrl,
      String sourceCredentials,
      ConnectorData query,
      UUID libraryId) {
    this(sourceType, sourceUrl, sourceCredentials, query, libraryId, null);
  }
}
