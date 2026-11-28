package io.opaa.directory.sync.connector;

import io.opaa.auth.OidcAddressPolicy;
import io.opaa.auth.OidcProvider;
import io.opaa.auth.OidcProviderRepository;
import io.opaa.common.ValidationException;
import io.opaa.directory.sync.DirectoryClient;
import io.opaa.directory.sync.DirectorySnapshot;
import io.opaa.directory.sync.DirectoryUnavailableException;
import io.opaa.directory.sync.keycloak.KeycloakDirectoryConnector;
import io.opaa.directory.sync.keycloak.KeycloakRealmAddress;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.dao.DataAccessException;

/**
 * The productive {@link DirectoryClient}: hands the read to the connector of the access stored for
 * the provider ({@link KeycloakDirectoryConnector}, ADR-0036, Entscheidung 3). Every failure is a
 * {@link DirectoryUnavailableException}, never an unchecked one, so {@code DirectorySyncService}
 * records {@code UNREACHABLE}. The address policy is re-applied at use time.
 */
public class ProviderDirectoryClient implements DirectoryClient {

  private final DirectoryConnectorRepository connectors;
  private final OidcProviderRepository providers;
  private final OidcAddressPolicy addressPolicy;
  private final KeycloakDirectoryConnector keycloak;

  public ProviderDirectoryClient(
      DirectoryConnectorRepository connectors,
      OidcProviderRepository providers,
      OidcAddressPolicy addressPolicy,
      KeycloakDirectoryConnector keycloak) {
    this.connectors = connectors;
    this.providers = providers;
    this.addressPolicy = addressPolicy;
    this.keycloak = keycloak;
  }

  @Override
  public DirectorySnapshot fetchSnapshot(UUID organizationId, UUID providerId)
      throws DirectoryUnavailableException {
    DirectoryConnector connector =
        readFromDatabase(() -> connectors.findByProviderId(providerId))
            .orElseThrow(
                () ->
                    new DirectoryUnavailableException(
                        "Für diesen Anbieter ist kein Verzeichniszugang hinterlegt."));
    OidcProvider provider =
        readFromDatabase(() -> providers.findById(providerId))
            .orElseThrow(
                () ->
                    new DirectoryUnavailableException(
                        "Der Anbieter dieses Verzeichnisabgleichs existiert nicht mehr."));
    // null exactly when the stored ciphertext could not be decrypted - see
    // DirectoryConnectorSecretConverter. Signing in without it would be a sign-in as nobody.
    if (connector.getClientSecret() == null || connector.getClientSecret().isBlank()) {
      throw new DirectoryUnavailableException(
          "Das hinterlegte Geheimnis des Dienstkontos lässt sich nicht entschlüsseln. Hinterlegen"
              + " Sie den Verzeichniszugang erneut.");
    }
    KeycloakRealmAddress address =
        asUnavailable(
            () -> {
              KeycloakRealmAddress resolved =
                  KeycloakRealmAddress.of(provider.getIssuerUri(), connector.getBaseUrl());
              addressPolicy.requireAllowed(resolved.baseUrl(), "Admin-API-Adresse");
              return resolved;
            });
    return keycloak.fetchSnapshot(address, connector.getClientId(), connector.getClientSecret());
  }

  /**
   * Spring wraps every persistence failure into a {@link DataAccessException} on its way out of the
   * repository proxy, so that - not the cause type - is what this layer can catch. The most
   * specific cause supplies the message, because the wrapper's own text names the query, not the
   * problem.
   */
  private <T> Optional<T> readFromDatabase(Supplier<Optional<T>> read)
      throws DirectoryUnavailableException {
    try {
      return read.get();
    } catch (DataAccessException e) {
      Throwable cause = NestedExceptionUtils.getMostSpecificCause(e);
      throw new DirectoryUnavailableException(
          "Der hinterlegte Verzeichniszugang konnte nicht gelesen werden: " + cause.getMessage(),
          e);
    }
  }

  private <T> T asUnavailable(Supplier<T> action) throws DirectoryUnavailableException {
    try {
      return action.get();
    } catch (ValidationException e) {
      throw new DirectoryUnavailableException(e.getMessage(), e);
    }
  }
}
