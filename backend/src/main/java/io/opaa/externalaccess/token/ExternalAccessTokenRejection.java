package io.opaa.externalaccess.token;

/**
 * Why a presented access token was refused (ADR-0035, Entscheidung 2); the marker goes into {@code
 * error_description} of {@code WWW-Authenticate} (ADR-0033, Entscheidung 8). Unknown, malformed and
 * foreign values share one answer, so the channel never confirms a token's existence.
 */
public enum ExternalAccessTokenRejection {

  /** No value matched - unknown, malformed, or of a person that no longer exists. */
  INVALID_TOKEN("invalid_token"),

  /** The token existed and was withdrawn - by the person or by the Systemverwaltung. */
  TOKEN_REVOKED("token_revoked"),

  /** The token reached its expiry. */
  TOKEN_EXPIRED("token_expired"),

  /** The installation switch is off - the Notaus, effective on the very next call. */
  CHANNEL_CLOSED("channel_closed"),

  /** The call came from outside the network range the channel is limited to. */
  NETWORK_NOT_ALLOWED("network_not_allowed"),

  /** The account behind the token is locked, expired, deactivated or otherwise not signed-in. */
  ACCOUNT_NOT_ACTIVE("account_not_active"),

  /**
   * The account of an identity provider has not signed in for too long; the token works again after
   * the next sign-in.
   */
  SIGN_IN_REQUIRED("sign_in_required");

  private final String marker;

  ExternalAccessTokenRejection(String marker) {
    this.marker = marker;
  }

  /** What {@code WWW-Authenticate} carries. */
  public String marker() {
    return marker;
  }
}
