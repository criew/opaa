package io.opaa.auth;

/**
 * Published by {@link UserService} once per provisioning, after the {@code users} row is committed
 * and the roles claim applied. Listeners are plain {@code @EventListener}s ({@link
 * UserService#findOrCreateUser} has no transaction), each with its own transaction; an exception
 * fails the request and stops later listeners, so their order is a contract.
 */
public record UserProvisionedEvent(
    User user, boolean createdHere, OidcProvider provider, TokenGroups tokenGroups) {

  /** The personal space is provisioned before any rights-affecting listener of this event. */
  public static final int PERSONAL_SPACE_ORDER = 100;

  /** The token's group memberships are written after the personal space. */
  public static final int TOKEN_GROUPS_ORDER = 200;

  /**
   * {@code provider} and {@code tokenGroups} are present together or not at all - a listener that
   * sees one may rely on the other, and {@link #hasGroupsClaim()} decides for both.
   */
  public UserProvisionedEvent {
    if ((provider == null) != (tokenGroups == null)) {
      throw new IllegalArgumentException(
          "provider and tokenGroups must be set together or left out together");
    }
  }

  /**
   * @param createdHere {@code true} only if this sign-in's own insert created {@code user}'s row -
   *     {@code false} for a returning account and for the loser of a concurrent first sign-in.
   */
  public static UserProvisionedEvent withoutTokenGroups(User user, boolean createdHere) {
    return new UserProvisionedEvent(user, createdHere, null, null);
  }

  /**
   * {@code provider} declares a groups claim, and {@code tokenGroups} is what this sign-in's token
   * said about it - which may be that it said nothing usable.
   */
  public static UserProvisionedEvent withTokenGroups(
      User user, boolean createdHere, OidcProvider provider, TokenGroups tokenGroups) {
    return new UserProvisionedEvent(user, createdHere, provider, tokenGroups);
  }

  /**
   * Whether a provider's groups claim is authoritative for this sign-in; {@link #provider()} and
   * {@link #tokenGroups()} are {@code null} otherwise. It does not say that the token carried any
   * groups - that is {@link #tokenGroups()}'s business alone.
   */
  public boolean hasGroupsClaim() {
    return provider != null;
  }
}
