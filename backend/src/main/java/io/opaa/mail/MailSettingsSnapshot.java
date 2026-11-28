package io.opaa.mail;

import io.opaa.api.types.MailEncryption;
import org.springframework.util.StringUtils;

/**
 * The SMTP configuration {@link MailSenderProvider} builds a transport from (ADR-0033 Entscheidung
 * 10), detached and with the password decrypted. {@link #toString()} omits the password.
 *
 * @param password the decrypted SMTP password, {@code null} when unauthenticated
 */
public record MailSettingsSnapshot(
    boolean enabled,
    String host,
    Integer port,
    String username,
    String password,
    MailEncryption encryption,
    String fromAddress,
    String fromName) {

  /**
   * Whether a send should be attempted at all: the master switch is on <em>and</em> a host is
   * configured. Either missing means {@link MailService} reports {@code Skipped} rather than
   * failing - a deployment without a mail server is a supported configuration, not a fault.
   */
  public boolean sendable() {
    return enabled && StringUtils.hasText(host);
  }

  /** Whether the transport authenticates; a blank username means an open relay on the inside. */
  public boolean authenticated() {
    return StringUtils.hasText(username);
  }

  @Override
  public String toString() {
    return "MailSettingsSnapshot[enabled="
        + enabled
        + ", host="
        + host
        + ", port="
        + port
        + ", username="
        + username
        + ", password="
        + (password == null ? "null" : "***")
        + ", encryption="
        + encryption
        + ", fromAddress="
        + fromAddress
        + ", fromName="
        + fromName
        + "]";
  }
}
