package io.opaa.security;

/**
 * Whether a purpose's unbound forms ({@code enc:v1:}, and legacy cleartext for {@link
 * CredentialsEncryptor}) are refused (ADR-0064, Entscheidung 6). Retired once two {@link
 * CiphertextRewrap} runs a confirmation interval apart, and none between, found none; then such
 * values are refused and new values written keyed. Lapses when an instance of another version has
 * run since.
 */
public interface LegacyCipherRetirement {

  /** Never refuses and remembers nothing; for tests and tools without a database. */
  LegacyCipherRetirement NEVER =
      new LegacyCipherRetirement() {
        @Override
        public boolean refusesLegacy(EncryptionPurpose purpose) {
          return false;
        }

        @Override
        public void measured(EncryptionPurpose purpose, int unbound) {}
      };

  /**
   * Whether {@code purpose} refuses its unbound forms; never while {@code
   * OPAA_ENCRYPTION_KEYED_FORMAT=false}.
   */
  boolean refusesLegacy(EncryptionPurpose purpose);

  /**
   * Whether new values of {@code purpose} are written keyed whatever {@link CipherFormatGate} says:
   * once retired, also after the retirement lapsed, because every version running beside it since
   * reads the keyed format.
   */
  default boolean writesKeyedOnly(EncryptionPurpose purpose) {
    return refusesLegacy(purpose);
  }

  /**
   * Reports that a run with the keyed format open found {@code unbound} values of {@code purpose}
   * in an unbound form; none twice, a confirmation interval apart, retires the purpose.
   */
  void measured(EncryptionPurpose purpose, int unbound);
}
