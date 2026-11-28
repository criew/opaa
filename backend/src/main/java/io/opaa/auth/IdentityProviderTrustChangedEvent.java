package io.opaa.auth;

import java.util.UUID;

/**
 * A person created an identity provider or changed what decides whose tokens it accepts and what
 * they grant. Published inside that transaction; {@link AuditorRoles} tells every auditor, since
 * these values allow signing in as any account of the provider.
 *
 * @param providerId the provider
 * @param displayName its name at the time of the change
 * @param created whether the provider is new
 */
public record IdentityProviderTrustChangedEvent(
    UUID providerId, String displayName, boolean created) {}
