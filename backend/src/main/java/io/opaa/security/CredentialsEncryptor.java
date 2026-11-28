package io.opaa.security;

import java.security.GeneralSecurityException;
import java.security.InvalidKeyException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * Encrypts/decrypts stored access credentials (ADR-0018 Entscheidung 4, ADR-0064) in the formats of
 * {@link EncryptionKeyring}, keys from {@link CredentialsEncryptionProperties}; every call names
 * the row's {@link CipherBinding}. Legacy cleartext: {@link #decrypt} returns a value without
 * {@code "enc:"} prefix unchanged and the next {@link #encrypt} encrypts it; an unknown {@code
 * "enc:"} format is never cleartext. Once {@link LegacyCipherRetirement} retires the unbound forms,
 * cleartext and {@code enc:v1:} are refused as unreadable.
 */
@Component
public class CredentialsEncryptor {

  static final String VARIABLE = "OPAA_CREDENTIALS_ENCRYPTION_KEY";
  static final String PREVIOUS_VARIABLE = "OPAA_CREDENTIALS_ENCRYPTION_PREVIOUS_KEYS";
  private static final String DOC_PAGE = "docs/handbuch/betrieb/netz-und-sicherheit.md";
  private static final Logger log = LoggerFactory.getLogger(CredentialsEncryptor.class);

  private final CredentialsEncryptionProperties properties;
  private final CipherFormatGate formatGate;
  private final LegacyCipherRetirement retirement;

  /** Refused values already named in the log of this process, at most {@link #REPORT_LIMIT}. */
  private final Set<CipherBinding> reported = ConcurrentHashMap.newKeySet();

  static final int REPORT_LIMIT = 1_000;

  public CredentialsEncryptor(
      CredentialsEncryptionProperties properties, CipherFormatGate formatGate) {
    this(properties, formatGate, LegacyCipherRetirement.NEVER);
  }

  @Autowired
  public CredentialsEncryptor(
      CredentialsEncryptionProperties properties,
      CipherFormatGate formatGate,
      LegacyCipherRetirement retirement) {
    this.properties = properties;
    this.formatGate = formatGate;
    this.retirement = retirement;
  }

  /**
   * Encrypts {@code plaintext} for the row of {@code binding}, or returns it unchanged if blank
   * ({@code null}/empty carry no credentials to protect - an {@code UPLOAD} library never carries
   * any ({@code chk_knowledge_libraries_upload_without_source}), a {@code FILESYSTEM} one by its
   * connector's validation). Requires a valid key for every non-blank value, see {@link
   * CredentialsEncryptionKeyMissingException}.
   */
  public String encrypt(String plaintext, CipherBinding binding) {
    if (!StringUtils.hasText(plaintext)) {
      return plaintext;
    }
    EncryptionKeyring keyring = requireKeyring();
    try {
      return keyring.encrypt(plaintext, binding, writesKeyed());
    } catch (GeneralSecurityException e) {
      throw new CredentialsEncryptionKeyMissingException(
          "Zugangsdaten konnten nicht verschlüsselt werden", e);
    }
  }

  /** Keyed while the gate is open, and always once the unbound forms were retired. */
  private boolean writesKeyed() {
    return formatGate.writesKeyedFormat()
        || retirement.writesKeyedOnly(EncryptionPurpose.CREDENTIALS);
  }

  /**
   * Decrypts a value {@link #encrypt} wrote for the row of {@code binding}; returns blank or
   * unprefixed (legacy cleartext) values unchanged until the unbound forms are retired. Throws
   * {@link CredentialsEncryptionKeyMissingException}, never garbage, for an unknown format, corrupt
   * blob, another row's value or a wrong, missing or unknown key. Readers should fail soft per row,
   * writers fail hard.
   */
  public String decrypt(String stored, CipherBinding binding) {
    if (!isEncrypted(stored)) {
      if (StringUtils.hasText(stored) && refusesLegacy()) {
        throw refused(binding, "cleartext");
      }
      return stored;
    }
    if (!EncryptionKeyring.isKnownFormat(stored)) {
      throw new CredentialsEncryptionKeyMissingException(
          "Gespeicherter Zugangsdaten-Wert hat ein unbekanntes Verschlüsselungsformat");
    }
    if (stored.startsWith(EncryptionKeyring.V1_PREFIX) && refusesLegacy()) {
      throw refused(binding, "enc:v1");
    }
    EncryptionKeyring keyring = requireKeyring();
    try {
      return keyring.decrypt(stored, binding);
    } catch (EncryptionKeyring.UnknownKeyException e) {
      throw new CredentialsEncryptionKeyMissingException(
          "Zugangsdaten konnten nicht entschlüsselt werden - sie sind mit einem Schlüssel"
              + " verschlüsselt, der weder in "
              + VARIABLE
              + " noch in "
              + PREVIOUS_VARIABLE
              + " steht. Siehe "
              + DOC_PAGE
              + ".",
          e);
    } catch (IllegalArgumentException | GeneralSecurityException e) {
      throw new CredentialsEncryptionKeyMissingException(
          "Zugangsdaten konnten nicht entschlüsselt werden - falscher oder fehlender"
              + " Verschlüsselungsschlüssel oder beschädigter Wert",
          e);
    }
  }

  private boolean refusesLegacy() {
    return retirement.refusesLegacy(EncryptionPurpose.CREDENTIALS);
  }

  private CredentialsEncryptionKeyMissingException refused(CipherBinding binding, String form) {
    if (reported.size() < REPORT_LIMIT && reported.add(binding)) {
      log.warn("Stored secret {} is in the retired form {} and is refused", binding, form);
    }
    return new CredentialsEncryptionKeyMissingException(
        "Gespeicherte Zugangsdaten liegen in einem nicht mehr zugelassenen Format vor (unverschlüsselt"
            + " oder enc:v1) und werden nicht verwendet; sie müssen neu eingetragen werden. Siehe "
            + DOC_PAGE
            + ".");
  }

  /**
   * The value {@code stored} of the row {@code from}, encrypted anew for the row {@code to} - for a
   * secret that moves to another row or column, where its old binding would no longer authenticate.
   * Legacy cleartext is encrypted; blank stays as it is. Fails like {@link #decrypt}.
   */
  public String rebind(String stored, CipherBinding from, CipherBinding to) {
    return encrypt(decrypt(stored, from), to);
  }

  /** Whether {@code stored} carries the encryption marker, in any format version. */
  public static boolean isEncrypted(String stored) {
    return stored != null && stored.startsWith(EncryptionKeyring.MARKER);
  }

  /**
   * Whether {@code stored} is in the keyed format, bound to its row: such a value that no key reads
   * can never be read at another row, so it must not be moved there as stored.
   */
  public static boolean isKeyed(String stored) {
    return stored != null && stored.startsWith(EncryptionKeyring.V2_PREFIX);
  }

  /**
   * {@code stored} under the current key, or {@code stored} itself if it is there already; for
   * {@link CiphertextRewrap}, which asks {@link CipherFormatGate} itself. With {@code keyed} the
   * result is in the keyed format; without, the format is kept: an {@code enc:v1:} value stays
   * unbound, so a version without the keyed format reads it with the current key.
   */
  String rewrap(String stored, CipherBinding binding, boolean keyed) {
    EncryptionKeyring keyring = requireKeyring();
    if (keyring.isCurrent(stored)) {
      return stored;
    }
    boolean toKeyed = keyed || isKeyed(stored);
    if (!toKeyed && keyring.isCurrentUnkeyed(stored)) {
      return stored;
    }
    String plaintext = decrypt(stored, binding);
    try {
      return keyring.encrypt(plaintext, binding, toKeyed);
    } catch (GeneralSecurityException e) {
      throw new CredentialsEncryptionKeyMissingException(
          "Zugangsdaten konnten nicht verschlüsselt werden", e);
    }
  }

  /** Whether decrypt-only keys of an earlier rotation are set. */
  boolean hasPreviousKeys() {
    return properties.previousKeys().stream().anyMatch(StringUtils::hasText);
  }

  /** The id of the current key, as the keyed format names it. */
  String currentKeyId() {
    return requireKeyring().currentKeyId();
  }

  /** Whether a current key is set at all; without one, nothing was ever stored with it. */
  boolean hasKey() {
    return StringUtils.hasText(properties.encryptionKey());
  }

  private EncryptionKeyring requireKeyring() {
    if (!hasKey()) {
      throw new CredentialsEncryptionKeyMissingException(
          "Zugangsdaten können nicht gespeichert oder gelesen werden: "
              + "opaa.security.credentials.encryption-key ("
              + VARIABLE
              + ") ist nicht gesetzt. Siehe "
              + DOC_PAGE
              + ".");
    }
    try {
      return EncryptionKeyring.of(
          properties.encryptionKey(),
          properties.previousKeys(),
          VARIABLE,
          PREVIOUS_VARIABLE,
          DOC_PAGE);
    } catch (InvalidKeyException e) {
      throw new CredentialsEncryptionKeyMissingException(e.getMessage(), e);
    }
  }
}
