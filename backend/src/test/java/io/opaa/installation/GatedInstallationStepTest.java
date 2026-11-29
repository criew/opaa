package io.opaa.installation;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.opaa.account.InitialAdministrator;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.auth.UserRepository;
import io.opaa.branding.BrandingSettingsService;
import io.opaa.directory.OidcProviderService;
import io.opaa.knowledge.MalwareScanSettingsService;
import io.opaa.llm.LlmModelService;
import io.opaa.llm.administration.ModelRoleAdministration;
import io.opaa.llm.embedding.EmbeddingModelService;
import io.opaa.mail.MailSettingsService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.core.env.Environment;
import org.springframework.transaction.PlatformTransactionManager;
import tools.jackson.databind.json.JsonMapper;

/**
 * An {@link InstallationService} over mocks for a step that hangs on a switch: the rules answer
 * with the real payloads and view of the mandatory steps, the subclass stubs its own payload.
 */
abstract class GatedInstallationStepTest {

  static final Instant NOW = Instant.EPOCH;

  final InstallationStateRepository states = mock(InstallationStateRepository.class);
  final InstallationStepRepository steps = mock(InstallationStepRepository.class);
  final StepRules rules = mock(StepRules.class);
  final ModelRoleAdministration modelRoles = mock(ModelRoleAdministration.class);
  final AuditEventRecorder audit = mock(AuditEventRecorder.class);
  final StepRules real =
      new StepRules(null, null, null, null, JsonMapper.builder().build(), null, null);

  @BeforeEach
  void stubTheMandatorySteps() {
    when(states.findForUpdate()).thenReturn(Optional.of(InstallationState.pending(NOW)));
    when(rules.firstAdminPayload(any()))
        .thenAnswer(call -> real.firstAdminPayload(call.getArgument(0)));
    when(rules.signInPayload(any())).thenAnswer(call -> real.signInPayload(call.getArgument(0)));
    when(rules.view(any(), any(), any()))
        .thenAnswer(
            call -> real.view(call.getArgument(0), call.getArgument(1), call.getArgument(2)));
  }

  InstallationService service(OfferedSteps offered, StepChecks checks) {
    return new InstallationService(
        states,
        steps,
        rules,
        checks,
        mock(InitialAdministrator.class),
        mock(OidcProviderService.class),
        mock(LlmModelService.class),
        mock(EmbeddingModelService.class),
        modelRoles,
        mock(MailSettingsService.class),
        mock(MalwareScanSettingsService.class),
        mock(BrandingSettingsService.class),
        offered,
        audit,
        mock(UserRepository.class),
        mock(DatabaseInstallationStatus.class),
        Clock.fixed(NOW, ZoneOffset.UTC),
        mock(Environment.class),
        mock(PlatformTransactionManager.class));
  }

  /**
   * Checks that pass every step, with the steps stored in memory and the gated step stored as
   * {@code gatedPayload}: the set-up for answering all steps in one go.
   */
  StepChecks passingChecksOverStoredSteps(String gatedPayload) {
    StepChecks checks = mock(StepChecks.class);
    when(rules.toStored(any(), any(), any()))
        .thenAnswer(
            call ->
                switch (call.<StepInput>getArgument(0).step()) {
                  case FIRST_ADMIN ->
                      new StepRules.Stored(
                          "{\"email\":\"it@stadt.example\",\"displayName\":\"IT\"}", "hash");
                  case SIGN_IN -> new StepRules.Stored("{\"mode\":\"LOCAL_ONLY\"}", null);
                  default -> new StepRules.Stored(gatedPayload, null);
                });
    when(checks.check(any(), any(), any(), any())).thenReturn(new StepChecks.Outcome(true, "ok"));
    Map<InstallationStep, InstallationStepRecord> stored = new EnumMap<>(InstallationStep.class);
    when(steps.save(any()))
        .thenAnswer(
            call -> {
              InstallationStepRecord record = call.getArgument(0);
              stored.put(record.getStep(), record);
              return record;
            });
    when(steps.findAll()).thenAnswer(call -> List.copyOf(stored.values()));
    when(steps.findForUpdate(any()))
        .thenAnswer(call -> Optional.ofNullable(stored.get(call.getArgument(0))));
    return checks;
  }

  static InstallationStepRecord mandatoryAdmin() {
    return record(
        InstallationStep.FIRST_ADMIN,
        "{\"email\":\"a@b.example\",\"displayName\":\"IT\"}",
        "hash",
        true);
  }

  static InstallationStepRecord mandatorySignIn() {
    return record(InstallationStep.SIGN_IN, "{\"mode\":\"LOCAL_ONLY\"}", null, true);
  }

  static InstallationStepRecord record(
      InstallationStep step, String payload, String secret, boolean checked) {
    InstallationStepRecord record = new InstallationStepRecord(step);
    record.replaceValues(payload, secret, NOW);
    if (checked) {
      record.recordCheck(true, "geprüft", NOW);
    }
    return record;
  }
}
