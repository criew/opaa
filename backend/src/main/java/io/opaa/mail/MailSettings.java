package io.opaa.mail;

import io.opaa.api.types.MailEncryption;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * The single, system-wide SMTP configuration (ADR-0033 Entscheidung 10). The password is held only
 * as ciphertext ({@code enc:v1:…}, {@code io.opaa.security.SettingsEncryptor}). The status fields
 * are written only by {@link MailSettingsRepository#recordSuccess} and {@link
 * MailSettingsRepository#recordFailure}; a save of this entity leaves them alone, so neither write
 * takes back the other.
 */
@Entity
@Table(name = "mail_settings")
public class MailSettings {

  /** Always {@code 1} - see the class Javadoc; enforced by {@code chk_mail_settings_singleton}. */
  public static final int SINGLETON_ID = 1;

  /** Maximum stored length of {@link #lastFailureReason}; longer causes are truncated. */
  static final int MAX_FAILURE_REASON_LENGTH = 500;

  @Id private Integer id;

  @Column(name = "enabled", nullable = false)
  private boolean enabled;

  @Column(name = "host", length = 255)
  private String host;

  @Column(name = "port")
  private Integer port;

  @Column(name = "username", length = 255)
  private String username;

  @Column(name = "password_ciphertext")
  private String passwordCiphertext;

  @Enumerated(EnumType.STRING)
  @Column(name = "encryption", length = 20, nullable = false)
  private MailEncryption encryption = MailEncryption.STARTTLS;

  @Column(name = "from_address", length = 320)
  private String fromAddress;

  @Column(name = "from_name", length = 120)
  private String fromName;

  @Column(name = "last_success_at", insertable = false, updatable = false)
  private Instant lastSuccessAt;

  @Column(name = "last_failure_at", insertable = false, updatable = false)
  private Instant lastFailureAt;

  @Column(
      name = "last_failure_reason",
      length = MAX_FAILURE_REASON_LENGTH,
      insertable = false,
      updatable = false)
  private String lastFailureReason;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @Column(name = "updated_by")
  private UUID updatedBy;

  protected MailSettings() {}

  public Integer getId() {
    return id;
  }

  public boolean isEnabled() {
    return enabled;
  }

  public String getHost() {
    return host;
  }

  public Integer getPort() {
    return port;
  }

  public String getUsername() {
    return username;
  }

  public String getPasswordCiphertext() {
    return passwordCiphertext;
  }

  public MailEncryption getEncryption() {
    return encryption;
  }

  public String getFromAddress() {
    return fromAddress;
  }

  public String getFromName() {
    return fromName;
  }

  public Instant getLastSuccessAt() {
    return lastSuccessAt;
  }

  public Instant getLastFailureAt() {
    return lastFailureAt;
  }

  public String getLastFailureReason() {
    return lastFailureReason;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }

  public UUID getUpdatedBy() {
    return updatedBy;
  }

  /**
   * Replaces every administrable field at once ({@code PUT} semantics). {@code passwordCiphertext}
   * is already encrypted.
   */
  void replaceSettings(
      boolean enabled,
      String host,
      Integer port,
      String username,
      String passwordCiphertext,
      MailEncryption encryption,
      String fromAddress,
      String fromName,
      UUID actorUserId) {
    this.enabled = enabled;
    this.host = host;
    this.port = port;
    this.username = username;
    this.passwordCiphertext = passwordCiphertext;
    this.encryption = encryption;
    this.fromAddress = fromAddress;
    this.fromName = fromName;
    this.updatedBy = actorUserId;
    this.updatedAt = Instant.now();
  }

  /** {@code reason} truncated to what the column holds. */
  static String truncate(String reason) {
    if (reason == null) {
      return null;
    }
    return reason.length() <= MAX_FAILURE_REASON_LENGTH
        ? reason
        : reason.substring(0, MAX_FAILURE_REASON_LENGTH);
  }
}
