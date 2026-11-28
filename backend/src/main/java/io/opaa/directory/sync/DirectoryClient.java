package io.opaa.directory.sync;

import java.util.UUID;

/**
 * The extension point between {@link DirectorySyncService} and an actual directory. Productive
 * implementation: {@code io.opaa.directory.sync.connector.ProviderDirectoryClient}, which reports
 * "unreachable" - never "zero groups" - while no access is stored.
 */
public interface DirectoryClient {

  /**
   * Reads the complete state of <b>one identity provider's</b> directory: its groups and, if
   * reported, its accounts' state.
   *
   * @throws DirectoryUnavailableException if the directory cannot be reached or answers with an error;
   *     never for "no groups", which is a valid, empty {@link DirectorySnapshot}.
   */
  DirectorySnapshot fetchSnapshot(UUID organizationId, UUID providerId)
      throws DirectoryUnavailableException;
}
