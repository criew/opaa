/**
 * Local accounts (ADR-0033): local issuer and tokens, passwords and lockout, self-service, handover
 * to an identity provider, the emergency account, account administration and the security filter
 * chain of the {@code oidc} profile. Account identity, credentials row and usability rule stay in
 * {@code io.opaa.auth} ({@link io.opaa.auth.LocalIssuer#URN}), which token processing also needs.
 */
package io.opaa.account;
