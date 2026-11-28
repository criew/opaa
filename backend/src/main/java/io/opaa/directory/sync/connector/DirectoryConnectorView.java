package io.opaa.directory.sync.connector;

import io.opaa.api.types.DirectoryConnectorType;
import java.time.Instant;

/**
 * A provider's stored directory access as the management sees it; carries no secret field at all.
 * {@code baseUrl} and {@code realm} are the effective values (override or derived from the issuer).
 */
public record DirectoryConnectorView(
    DirectoryConnectorType type,
    String baseUrl,
    String realm,
    String clientId,
    Instant updatedAt) {}
