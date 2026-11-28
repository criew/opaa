package io.opaa.library;

import io.opaa.api.types.AssetOwnerType;
import io.opaa.connection.profile.LibraryConnection.Responsible;
import io.opaa.indexing.spi.ConnectorData;
import io.opaa.knowledge.SourceType;
import java.net.URI;
import java.util.UUID;

/**
 * Parameters for {@link KnowledgeLibraryService#createLibrary}, the domain counterpart of {@code
 * LibraryRequest}.
 *
 * @param ownerType {@code null} means {@code USER} (the creator)
 * @param schedule {@code null} for none; anything but {@code DISABLED} on {@code UPLOAD} is refused
 */
public record LibraryCreation(
    String name,
    String description,
    AssetOwnerType ownerType,
    UUID ownerId,
    SourceType sourceType,
    String sourcePath,
    URI sourceUrl,
    String sourceCredentials,
    ConnectorData sourceSettings,
    LibraryScheduleUpdate schedule,
    UUID connectionProfileId,
    NewSourceConsent sourceConsent) {

  /**
   * The source consent a library on an OAuth profile takes over: the caller's pending connection
   * and who answers for it, {@code null} for the creator.
   */
  public record NewSourceConsent(UUID pendingConnectionId, Responsible responsible) {}

  /** A library without a source consent of its own. */
  public LibraryCreation(
      String name,
      String description,
      AssetOwnerType ownerType,
      UUID ownerId,
      SourceType sourceType,
      String sourcePath,
      URI sourceUrl,
      String sourceCredentials,
      ConnectorData sourceSettings,
      LibraryScheduleUpdate schedule,
      UUID connectionProfileId) {
    this(
        name,
        description,
        ownerType,
        ownerId,
        sourceType,
        sourcePath,
        sourceUrl,
        sourceCredentials,
        sourceSettings,
        schedule,
        connectionProfileId,
        null);
  }

  /** A library with its own address. */
  public LibraryCreation(
      String name,
      String description,
      AssetOwnerType ownerType,
      UUID ownerId,
      SourceType sourceType,
      String sourcePath,
      URI sourceUrl,
      String sourceCredentials,
      ConnectorData sourceSettings,
      LibraryScheduleUpdate schedule) {
    this(
        name,
        description,
        ownerType,
        ownerId,
        sourceType,
        sourcePath,
        sourceUrl,
        sourceCredentials,
        sourceSettings,
        schedule,
        null);
  }

  /** This request with {@code url} as its address. */
  LibraryCreation withSourceUrl(URI url) {
    return new LibraryCreation(
        name,
        description,
        ownerType,
        ownerId,
        sourceType,
        sourcePath,
        url,
        sourceCredentials,
        sourceSettings,
        schedule,
        connectionProfileId,
        sourceConsent);
  }
}
