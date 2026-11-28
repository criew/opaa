package io.opaa.indexing.spi;

import io.opaa.knowledge.KnowledgeLibrary;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * One kind of library source as a Spring bean, reached only via {@code SourceConnectorRegistry}.
 * Owns validation, connector settings (ADR-0038) and connection test; the administration owns
 * permissions, persistence and audit. A parameter {@code stored} is always the effective
 * configuration (own merged with profile defaults). Refused input throws {@link
 * io.opaa.common.ValidationException} (German).
 */
public interface SourceConnector {

  SourceConnectorDescriptor descriptor();

  /**
   * Reads connector settings as a request carries them into their normalised form; an unknown field
   * or a malformed value is refused. By default a connector has no settings and refuses any but an
   * empty object.
   */
  default ConnectorData readSettings(ConnectorData requested) {
    requested.requireOnly(Set.of());
    return requested.isEmpty() ? null : requested;
  }

  /**
   * The top-level keys the connector settings may carry - the only keys a profile default may name.
   * None by default, matching the default {@link #readSettings}.
   */
  default Set<String> settingsKeys() {
    return Set.of();
  }

  /**
   * Checks the values of a profile's connector defaults beyond their kind; {@code read} has passed
   * {@link ProfileDefaults#read} already and is never {@code null}. Returns what the profile keeps;
   * by default {@code read} unchanged.
   */
  default ConnectorData readProfileDefaults(ConnectorData read) {
    return read;
  }

  /**
   * The scopes a profile's sign-in asks for under its connector defaults {@code profileDefaults}
   * where the profile names none itself; {@code null} (the default) for the scopes the sign-in
   * declares. A default that changes them changes the profile's registration (ADR-0038,
   * Entscheidung 7). Never a secret.
   */
  default String signInScopes(ConnectorData profileDefaults) {
    return null;
  }

  /**
   * Rejects the scopes a profile names itself ({@code profileScopes}, never {@code null}) where its
   * connector defaults {@code profileDefaults} need others, before the profile is stored; by
   * default every value passes.
   *
   * @throws io.opaa.common.ValidationException with a German message naming the missing scopes
   */
  default void checkProfileScopes(String profileScopes, ConnectorData profileDefaults) {}

  /**
   * The address {@link #validate} stores for {@code requested}, {@code null} included - what the
   * core compares against the stored origin before it keeps stored credentials. A connector with a
   * fixed target returns it here; by default the request is taken as sent.
   */
  default String normalizeSourceUrl(String requested) {
    return requested;
  }

  /**
   * What stored credentials are bound to under {@code settings} besides the origin of their
   * address, {@code null} for nothing more. The value is opaque to the core: credentials stay valid
   * only while origin and binding stay the same, and the target a secret is issued for is both. By
   * default the imitated account ({@link #assertionSubject}); a file server binds the share. No
   * secret.
   */
  default String credentialBinding(SourceSettings settings) {
    String subject = assertionSubject(settings.connectorSettings());
    return subject == null || subject.isBlank() ? null : subject.trim();
  }

  /**
   * The account a service account key imitates under {@code settings}, {@code null} for none
   * (ADR-0040, Entscheidung 4). The core signs the assertion with it. No secret.
   */
  default String assertionSubject(ConnectorData settings) {
    return null;
  }

  /**
   * Validates the complete configuration of a new library and returns its normalised form - the
   * connection fields as they are stored, the connector settings as {@link #configureNew} applies
   * them.
   */
  SourceSettings validate(SourceSettings requested);

  /**
   * Validates a configuration change against {@code stored}; connection fields matter only when
   * {@code replacesConnection}, absent settings stay as stored. Returns what {@link #applyChange}
   * applies. By default a new connection passes {@link #validate}, settings alone pass {@link
   * #readSettings}.
   */
  default SourceSettings validateChange(
      SourceSettings stored, SourceSettings requested, boolean replacesConnection) {
    if (replacesConnection) {
      return ConnectorChecks.validateReplacement(this::validate, stored, requested);
    }
    return requested.connectorSettings() == null
        ? requested
        : requested.withConnectorSettings(readSettings(requested.connectorSettings()));
  }

  /**
   * Writes the connector settings of {@link #validate}'s result onto an unsaved library; by default
   * stores them as they are, nothing when there are none.
   */
  default void configureNew(KnowledgeLibrary library, SourceSettings validated) {
    if (validated.connectorSettings() != null) {
      library.updateSourceSettings(validated.connectorSettings().toJson());
    }
  }

  /**
   * Writes the connector settings of {@link #validateChange}'s result; {@code own} are the ones
   * {@code library} itself carries until then, without the defaults of its profile. By default
   * present settings replace the own ones, absent ones leave them.
   */
  default void applyChange(KnowledgeLibrary library, ConnectorData own, SourceSettings validated) {
    if (validated.connectorSettings() != null) {
      library.updateSourceSettings(validated.connectorSettings().toJson());
    }
  }

  /**
   * The connector settings {@code stored} on {@code library} as a caller sees them, {@code null}
   * for none. By default only a manager ({@code manager}) sees them, whole; a connector that shows
   * readers what the library covers overrides this deliberately. Never a secret - the settings
   * carry none (ADR-0038, Entscheidung 3).
   */
  default ConnectorData settingsView(
      KnowledgeLibrary library, ConnectorData stored, boolean manager) {
    return manager ? stored : null;
  }

  /**
   * The effective connector settings {@code stored} of {@code library} in comparable form, keyed by
   * the field name the audit records when a value changes. The state follows from {@code stored}
   * alone: before and after a change both are asked with the changed library, which only identifies
   * it (id, log).
   */
  default Map<String, Object> settingsState(KnowledgeLibrary library, ConnectorData stored) {
    return Map.of();
  }

  /**
   * Discards the run state a saved change invalidates - {@code addressChanged} for a new {@code
   * sourceUrl}, {@code changedSettings} with the {@link #settingsState} keys that changed.
   */
  default void onSourceChanged(
      KnowledgeLibrary library, boolean addressChanged, Set<String> changedSettings) {}

  /**
   * The address of the account at the provider an OAuth consent was just given as, read with the
   * access token in {@code settings}; empty where the connector names none (the default). Shown to
   * whoever manages the connection, never a secret.
   *
   * @throws SourceCredentialsException when the provider cannot be asked
   */
  default Optional<String> connectedAccount(SourceSettings settings) {
    return Optional.empty();
  }

  /**
   * Probes {@code settings} the way a run would reach the source. A source problem is the result,
   * not an exception; only the caller's own mistake is refused.
   *
   * @param stored the effective connector settings of the stored library the probe is for, {@code
   *     null} before one exists
   */
  SourceConnectionTestResult testConnection(SourceSettings settings, ConnectorData stored);
}
