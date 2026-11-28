/**
 * Personal access tokens of the external-access channel (ADR-0035, Entscheidung 2): an opaque value
 * with fixed prefix, stored only as HMAC hash ({@code io.opaa.security.LocalAuthKeyService}), bound
 * to a person, an immutable library selection and a mandatory expiry. The effective view is
 * computed per call ({@link io.opaa.externalaccess.token.ExternalAccessTokenScopeService}). Nothing
 * here logs a token prefix ({@code ExternalAccessTokenAuthenticationIntegrationTest} holds that).
 */
package io.opaa.externalaccess.token;
