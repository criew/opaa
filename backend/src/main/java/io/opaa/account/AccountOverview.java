package io.opaa.account;

import io.opaa.api.types.ProviderType;
import io.opaa.auth.OidcProvider;
import io.opaa.auth.User;
import java.util.Objects;

/**
 * One account as the administration sees it: a local account with its {@link LocalUserOverview}, or
 * a provider account with its provider row ({@code null} once deleted, ADR-0025); never both.
 *
 * @param roleManagedByProvider an enabled provider with a roles claim is authoritative for the role
 *     (ADR-0025, Entscheidung 4), so {@code UserService#updateRole} refuses a manual change
 */
public record AccountOverview(
    User user, OidcProvider provider, LocalUserOverview local, boolean roleManagedByProvider) {

  public AccountOverview {
    Objects.requireNonNull(user, "user");
    if (local != null && provider != null) {
      throw new IllegalArgumentException("an account is local or belongs to a provider, not both");
    }
    if (local != null && local.user() != user) {
      throw new IllegalArgumentException("the local overview must describe the same user");
    }
  }

  static AccountOverview local(LocalUserOverview local) {
    return new AccountOverview(local.user(), null, local, false);
  }

  static AccountOverview ofProvider(User user, OidcProvider provider) {
    boolean managed =
        provider != null && provider.isEnabled() && provider.getClaimMapping().rolesClaim() != null;
    return new AccountOverview(user, provider, null, managed);
  }

  public boolean isLocal() {
    return local != null;
  }

  public ProviderType providerType() {
    return isLocal() ? ProviderType.LOCAL : ProviderType.OIDC;
  }
}
