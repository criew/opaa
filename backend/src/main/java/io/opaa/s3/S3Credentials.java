package io.opaa.s3;

/**
 * Static S3 credentials (ADR-0027, Entscheidung 7), stored as {@code
 * accessKey:secretKey[:sessionToken]}; neither key may contain a colon. No key appears in a log
 * line, exception message or API response: {@link #toString()} reveals no part, and only {@link
 * S3ClientSettings} hands the values to the SDK.
 */
public record S3Credentials(String accessKey, String secretKey, String sessionToken) {

  public S3Credentials {
    if (accessKey == null || accessKey.isBlank()) {
      throw new InvalidCredentialsFormatException("Der Access Key ist erforderlich.");
    }
    if (secretKey == null || secretKey.isBlank()) {
      throw new InvalidCredentialsFormatException("Der Secret Key ist erforderlich.");
    }
    if (accessKey.indexOf(':') >= 0 || secretKey.indexOf(':') >= 0) {
      throw new InvalidCredentialsFormatException(
          "Access Key und Secret Key dürfen keinen Doppelpunkt enthalten.");
    }
    if (sessionToken != null && sessionToken.isBlank()) {
      sessionToken = null;
    }
  }

  /**
   * Parses the stored form.
   *
   * @throws InvalidCredentialsFormatException with a German, user-facing message when the value is
   *     blank, lacks the {@code accessKey:secretKey} separator or carries a third colon
   */
  public static S3Credentials parse(String stored) {
    if (stored == null || stored.isBlank()) {
      throw new InvalidCredentialsFormatException(
          "Für einen S3-Objektspeicher sind Zugangsdaten erforderlich.");
    }
    int first = stored.indexOf(':');
    if (first < 0) {
      throw new InvalidCredentialsFormatException(
          "S3-Zugangsdaten bestehen aus Access Key und Secret Key, getrennt durch einen"
              + " Doppelpunkt (accessKey:secretKey), optional gefolgt von :sessionToken.");
    }
    String accessKey = stored.substring(0, first);
    String rest = stored.substring(first + 1);
    int second = rest.indexOf(':');
    String secretKey = second < 0 ? rest : rest.substring(0, second);
    String sessionToken = second < 0 ? null : rest.substring(second + 1);
    if (sessionToken != null && sessionToken.indexOf(':') >= 0) {
      throw new InvalidCredentialsFormatException(
          "S3-Zugangsdaten enthalten mehr als zwei Doppelpunkte: Access Key und Secret Key dürfen"
              + " keinen Doppelpunkt enthalten, und ein Session-Token trägt keinen.");
    }
    return new S3Credentials(accessKey, secretKey, sessionToken);
  }

  public boolean hasSessionToken() {
    return sessionToken != null;
  }

  /** The stored form, {@code accessKey:secretKey[:sessionToken]}. */
  public String stored() {
    return accessKey + ":" + secretKey + (sessionToken == null ? "" : ":" + sessionToken);
  }

  @Override
  public String toString() {
    return "S3Credentials[accessKey=***, secretKey=***, sessionToken="
        + (sessionToken == null ? "none" : "***")
        + "]";
  }

  /** Thrown by {@link #parse} and the constructor for a value that cannot be a credential. */
  public static final class InvalidCredentialsFormatException extends RuntimeException {
    public InvalidCredentialsFormatException(String message) {
      super(message);
    }
  }
}
