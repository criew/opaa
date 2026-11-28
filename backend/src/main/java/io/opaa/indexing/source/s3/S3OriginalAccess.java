package io.opaa.indexing.source.s3;

import io.opaa.indexing.spi.SourceSettings;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.s3.S3AccessException;
import io.opaa.s3.S3Connection;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Reads an indexed object back for the citation jump (ADR-0027, Entscheidung 5); reader permission
 * is the caller's. Bounded like a probe ({@link S3ClientFactory#createForProbe}); the endpoint is
 * validated on every call, the download capped at {@code opaa.indexing.s3.max-object-size-bytes}.
 */
public class S3OriginalAccess {

  private static final Logger log = LoggerFactory.getLogger(S3OriginalAccess.class);

  private final S3ClientFactory clientFactory;
  private final S3Properties properties;

  public S3OriginalAccess(S3ClientFactory clientFactory, S3Properties properties) {
    this.clientFactory = clientFactory;
    this.properties = properties;
  }

  /**
   * The ceiling every download here is capped at ({@code opaa.indexing.s3.max-object-size-bytes}) -
   * the bound a caller that re-reads the delivered stream must apply as well, so a legitimately
   * indexed object does not become unreadable behind a smaller bound of another storage.
   */
  public long maxObjectSizeBytes() {
    return properties.maxObjectSizeBytes();
  }

  /**
   * Downloads the object {@code filePath} names into a temp file <b>the caller deletes</b>, or
   * empty when it resolves to no object of this library: bad path or configuration, key outside the
   * scopes, object gone, archived, oversize, or {@code 403} on the object (AWS without {@code
   * s3:ListBucket}).
   *
   * @throws S3AccessException when the store is unreachable or refuses the request as a whole
   */
  public Optional<S3Download> download(
      KnowledgeLibrary library, SourceSettings source, String filePath)
      throws S3AccessException, InterruptedException {
    Optional<S3ObjectRef> parsed = S3ObjectRef.parse(filePath);
    if (parsed.isEmpty()) {
      return Optional.empty();
    }
    S3ObjectRef ref = parsed.get();
    S3SourceSettings settings;
    try {
      settings = S3SourceSettingsJson.of(source.connectorSettings());
    } catch (S3SourceSettings.InvalidS3SourceSettingsException
        | S3Scope.InvalidS3ScopeException e) {
      log.warn(
          "Library {} has an unreadable S3 configuration: {}", library.getId(), e.getMessage());
      return Optional.empty();
    }
    if (settings == null) {
      log.warn("Library {} carries no S3 configuration", library.getId());
      return Optional.empty();
    }
    Optional<S3Scope> scope = settings.scopeOf(ref.bucket(), ref.key());
    if (scope.isEmpty()) {
      log.info(
          "Object {} lies outside every scope of library {}",
          library.loggedNames().of(filePath),
          library.getId());
      return Optional.empty();
    }
    S3Connection connection;
    try {
      connection = S3LibraryConnection.of(source, source.sourceCredentials(), settings);
    } catch (S3LibraryConnection.InvalidS3ConfigurationException e) {
      log.warn("Library {} has a defective S3 connection: {}", library.getId(), e.getMessage());
      return Optional.empty();
    }
    try (S3ObjectStore store = clientFactory.createForProbe(connection, List.of(scope.get()))) {
      return Optional.of(store.getObject(ref.bucket(), ref.key()));
    } catch (S3AccessException.ObjectNotFound
        | S3AccessException.ReadForbidden
        | S3AccessException.Archived
        | S3AccessException.ObjectTooLarge e) {
      log.info(
          "Object {} is not servable: {}",
          library.loggedNames().of(filePath),
          library.loggedNames().of(e.getMessage()));
      return Optional.empty();
    }
  }
}
