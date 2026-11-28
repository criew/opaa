package io.opaa.library;

import io.opaa.auth.CurrentUser;
import io.opaa.indexing.spi.ConnectorData;
import io.opaa.knowledge.SourceType;
import java.net.URI;
import java.util.UUID;

/**
 * Parameters for {@link SourceConnectionTestService#test(SourceConnectionTest, CurrentUser)}.
 *
 * @param libraryId {@code null} for a standalone test; set to probe stored credentials
 * @param connectionProfileId {@code null}: the library's current one, without library own address
 * @param privateLibrary without {@code libraryId}: probe via the caller's connected account
 */
public record SourceConnectionTest(
    SourceType sourceType,
    String sourcePath,
    URI sourceUrl,
    String sourceCredentials,
    UUID libraryId,
    ConnectorData connectorSettings,
    UUID connectionProfileId,
    boolean privateLibrary,
    UUID pendingConnectionId) {

  /** A test without a pending source consent. */
  public SourceConnectionTest(
      SourceType sourceType,
      String sourcePath,
      URI sourceUrl,
      String sourceCredentials,
      UUID libraryId,
      ConnectorData connectorSettings,
      UUID connectionProfileId,
      boolean privateLibrary) {
    this(
        sourceType,
        sourcePath,
        sourceUrl,
        sourceCredentials,
        libraryId,
        connectorSettings,
        connectionProfileId,
        privateLibrary,
        null);
  }

  /** A test of a shared library. */
  public SourceConnectionTest(
      SourceType sourceType,
      String sourcePath,
      URI sourceUrl,
      String sourceCredentials,
      UUID libraryId,
      ConnectorData connectorSettings,
      UUID connectionProfileId) {
    this(
        sourceType,
        sourcePath,
        sourceUrl,
        sourceCredentials,
        libraryId,
        connectorSettings,
        connectionProfileId,
        false);
  }

  /** A test with its own address. */
  public SourceConnectionTest(
      SourceType sourceType,
      String sourcePath,
      URI sourceUrl,
      String sourceCredentials,
      UUID libraryId,
      ConnectorData connectorSettings) {
    this(sourceType, sourcePath, sourceUrl, sourceCredentials, libraryId, connectorSettings, null);
  }
}
