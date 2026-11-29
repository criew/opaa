package io.opaa.connection.profile;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.opaa.audit.AuditEventRecorder;
import io.opaa.connection.token.ConnectionSecrets;
import io.opaa.connection.token.TestSecrets;
import io.opaa.indexing.credentials.ServiceAccountTokens;
import io.opaa.indexing.registry.SourceConnectorRegistry;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.notification.NotificationService;
import io.opaa.permission.CapabilityService;
import io.opaa.security.CredentialsEncryptor;
import io.opaa.security.TargetAddressValidator;
import java.time.Clock;
import org.springframework.beans.factory.ObjectProvider;

/**
 * The composition and the transitions over repository doubles, for unit tests of the moves between
 * frames: {@code connections} and {@code profiles} answer which profile a library is on, {@code
 * libraries} the stored rows the secret store reads.
 */
public final class TransitionWiring {

  public final EffectiveSourceSettings effective;
  public final ConnectionSecrets secrets;
  public final TestSecrets.Store store;
  public final SourceTransitions transitions;
  public final AuditEventRecorder audit = mock(AuditEventRecorder.class);
  private final SourceConnectorRegistry registry;
  private final LibraryConnectionRepository connections;
  private final ConnectionProfileRepository profiles;
  private final KnowledgeLibraryRepository libraries;

  public TransitionWiring(
      SourceConnectorRegistry registry,
      LibraryConnectionRepository connections,
      ConnectionProfileRepository profiles,
      KnowledgeLibraryRepository libraries) {
    this(registry, connections, profiles, libraries, new TestSecrets.Store());
  }

  /** The wiring with the libraries' rows in {@code store}. */
  @SuppressWarnings("unchecked")
  public TransitionWiring(
      SourceConnectorRegistry registry,
      LibraryConnectionRepository connections,
      ConnectionProfileRepository profiles,
      KnowledgeLibraryRepository libraries,
      TestSecrets.Store store) {
    ObjectProvider<SourceConnectorRegistry> provider = mock(ObjectProvider.class);
    when(provider.getObject()).thenReturn(registry);
    ConnectorTypePolicyRepository policies = mock(ConnectorTypePolicyRepository.class);
    this.registry = registry;
    this.connections = connections;
    this.profiles = profiles;
    this.libraries = libraries;
    this.store = store;
    this.secrets = TestSecrets.overLibraries(connections, libraries, store);
    this.effective =
        new EffectiveSourceSettings(
            connections,
            profiles,
            libraries,
            new SourceBlocks(
                policies,
                connections,
                profiles,
                new ProfileRequirements(policies, provider),
                secrets,
                provider),
            secrets,
            provider,
            new ServiceAccountTokens(TargetAddressValidator.disabled(), Clock.systemUTC()));
    this.transitions = new SourceTransitions(effective, secrets, registry, audit);
  }

  /** The profile service over this wiring, releasing private libraries for real. */
  public ConnectionProfileService profileService(Clock clock) {
    return profileService(
        secrets,
        mock(CredentialsEncryptor.class),
        new PrivateLibraryRelease(
            connections, libraries, transitions, mock(NotificationService.class), clock),
        clock);
  }

  /** The profile service over this wiring with the test's own secrets, encryptor and release. */
  public ConnectionProfileService profileService(
      ConnectionSecrets secrets,
      CredentialsEncryptor encryptor,
      PrivateLibraryRelease release,
      Clock clock) {
    return new ConnectionProfileService(
        profiles,
        connections,
        libraries,
        registry,
        secrets,
        TestPersonCounts.NO_PERSONS,
        TestPersonCounts.NO_CONSENTS,
        TestPersonCounts.numbers(),
        transitions,
        encryptor,
        audit,
        mock(CapabilityService.class),
        release,
        mock(ProfileFullSync.class),
        clock);
  }
}
