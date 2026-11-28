package io.opaa.security;

/**
 * Raised by {@link CredentialsEncryptor#encrypt(String, CipherBinding)} for a non-blank value when
 * {@code opaa.security.credentials.encryption-key} ({@code OPAA_CREDENTIALS_ENCRYPTION_KEY}) is
 * missing or no valid Base64 AES-256 key. {@code GlobalExceptionHandler} maps it to {@code 503}.
 * Never carries the plaintext in its message.
 */
public class CredentialsEncryptionKeyMissingException extends RuntimeException {

  public CredentialsEncryptionKeyMissingException(String message) {
    super(message);
  }

  public CredentialsEncryptionKeyMissingException(String message, Throwable cause) {
    super(message, cause);
  }
}
