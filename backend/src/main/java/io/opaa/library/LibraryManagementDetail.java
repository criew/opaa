package io.opaa.library;

import io.opaa.api.types.AssetRole;
import io.opaa.indexing.spi.ConnectorData;

/**
 * The management-only half of a {@link LibraryDetail}: always present, every field {@code null}
 * below {@link AssetRole#MANAGER}.
 *
 * @param sourceCredentialsSet whether a credential is stored, never the credential (ADR-0018)
 * @param schedule {@code null} for an {@code UPLOAD} library, also for a {@code MANAGER}
 */
public record LibraryManagementDetail(
    String sourcePath,
    String sourceUrl,
    Boolean sourceCredentialsSet,
    Boolean pushSecretSet,
    ConnectorData connectorSettings,
    Integer fullSyncIntervalDefaultDays,
    LibraryScheduleDetail schedule,
    Boolean lastScheduledRunsFailed,
    Long storageQuotaBytes,
    Long storageUsedBytes,
    LibraryExternalAccess externalAccess) {

  public static final LibraryManagementDetail EMPTY =
      new LibraryManagementDetail(null, null, null, null, null, null, null, null, null, null, null);
}
