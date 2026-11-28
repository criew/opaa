package io.opaa.auth.web;

import io.opaa.account.LocalAuthSettings;
import io.opaa.account.LocalAuthSettingsRepository;
import io.opaa.account.LocalSelfServiceAvailability;
import io.opaa.api.dto.AuthConfigResponse;
import io.opaa.api.dto.LocalAccountsConfig;
import io.opaa.api.dto.OidcSignInProvider;
import io.opaa.auth.AuthProperties;
import io.opaa.auth.OidcProvider;
import io.opaa.auth.OidcProviderRegistry;
import io.opaa.auth.OidcProviderRepository;
import io.opaa.common.FeatureFlags;
import io.opaa.common.InstallationStatus;
import java.util.List;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * What the sign-in page needs before a session (ADR-0025, Entscheidung 5): the mode and every
 * enabled OIDC provider in order (enabled, not "decoder ready", since a failed decoder is retried
 * on the first token). {@code localAccounts} comes from {@link OidcProviderRegistry} and {@link
 * LocalSelfServiceAvailability}, the same sources the paths act on (ADR-0033). {@code features}
 * carries the feature flags (ADR-0044), {@code installationPending} the setup state (ADR-0060).
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthConfigController {

  private static final String OIDC_MODE = "oidc";

  private final AuthProperties authProperties;
  private final OidcProviderRepository providerRepository;
  private final OidcProviderRegistry providerRegistry;
  private final LocalAuthSettingsRepository settingsRepository;
  private final ObjectProvider<LocalSelfServiceAvailability> selfServiceFlows;
  private final FeatureFlags featureFlags;
  private final ObjectProvider<InstallationStatus> installationStatus;

  public AuthConfigController(
      AuthProperties authProperties,
      OidcProviderRepository providerRepository,
      OidcProviderRegistry providerRegistry,
      LocalAuthSettingsRepository settingsRepository,
      ObjectProvider<LocalSelfServiceAvailability> selfServiceFlows,
      FeatureFlags featureFlags,
      ObjectProvider<InstallationStatus> installationStatus) {
    this.authProperties = authProperties;
    this.providerRepository = providerRepository;
    this.providerRegistry = providerRegistry;
    this.settingsRepository = settingsRepository;
    this.selfServiceFlows = selfServiceFlows;
    this.featureFlags = featureFlags;
    this.installationStatus = installationStatus;
  }

  @GetMapping("/config")
  public AuthConfigResponse getAuthConfig() {
    String mode = authProperties.mode();
    List<OidcSignInProvider> providers =
        OIDC_MODE.equals(mode)
            ? providerRepository.findAllByEnabledTrueOrderBySortOrderAscDisplayNameAsc().stream()
                .filter(provider -> !provider.isLocal())
                .map(this::toSignInProvider)
                .toList()
            : List.of();
    AuthConfigResponse response =
        new AuthConfigResponse(
            mode,
            providers,
            localAccounts(mode),
            FeaturesConfigMapper.toFeaturesConfig(featureFlags.asMap()));
    response.setInstallationPending(
        installationStatus.getIfAvailable(() -> () -> false).isPending());
    return response;
  }

  private LocalAccountsConfig localAccounts(String mode) {
    // The mode is this endpoint's own condition - neither the registry nor the flows know that the
    // whole oidc chain is absent outside that profile. Everything else is read where the request
    // paths read it, never recomputed from the rows: the switch from the registry the flows rest on
    // themselves, so no field of this object can contradict another.
    boolean oidc = OIDC_MODE.equals(mode);
    LocalSelfServiceAvailability flows =
        selfServiceFlows.getIfAvailable(() -> LocalSelfServiceAvailability.NONE);
    LocalAuthSettings.Values settings =
        settingsRepository
            .findSingleton()
            .map(LocalAuthSettings::values)
            .orElseGet(LocalAuthSettings.Values::defaults);
    return new LocalAccountsConfig(
        oidc && providerRegistry.localAccountsEnabled(),
        oidc && flows.isSelfRegistrationAvailable(),
        oidc && flows.isPasswordResetAvailable(),
        settings.passwordMinLength());
  }

  private OidcSignInProvider toSignInProvider(OidcProvider provider) {
    return new OidcSignInProvider(
        provider.getId(),
        provider.getDisplayName(),
        provider.getIssuerUri(),
        provider.getClientId(),
        provider.isDefaultProvider(),
        provider.getSortOrder());
  }
}
