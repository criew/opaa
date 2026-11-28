package io.opaa.installation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.opaa.audit.AuditEvent;
import io.opaa.common.FeatureFlags;
import io.opaa.common.ValidationException;
import io.opaa.installation.InstallationState.CompletionSource;
import io.opaa.organization.Organization;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.env.MockEnvironment;

/**
 * The transcription model step hangs on the feature speech-input (ADR-0060, Entscheidung 16): with
 * it on, the completion switches the role on through the model administration; with it off, the
 * step is neither listed, saved, skipped nor completed, and a step saved while it was on holds
 * nothing up and is left out.
 */
class InstallationServiceSpeechInputTest extends GatedInstallationStepTest {

  private static final String TRANSCRIPTION =
      "{\"baseUrl\":\"http://speaches:8000/v1\",\"model\":\"whisper\",\"language\":\"en\"}";

  @BeforeEach
  void stubTheGatedStep() {
    when(rules.transcriptionModelPayload(any()))
        .thenAnswer(call -> real.transcriptionModelPayload(call.getArgument(0)));
  }

  @Test
  void theCompletionSwitchesTheCheckedTranscriptionModelOnThroughTheAdministration() {
    when(steps.findAll())
        .thenReturn(
            List.of(
                mandatoryAdmin(),
                mandatorySignIn(),
                record(InstallationStep.TRANSCRIPTION_MODEL, TRANSCRIPTION, "chiffrat", true)));
    when(rules.apiKey(InstallationStep.TRANSCRIPTION_MODEL, "chiffrat")).thenReturn("sk-stt");

    service(true).complete(CompletionSource.INSTALLATION_API);

    verify(modelRoles)
        .installTranscription(
            Organization.DEFAULT_ID,
            InstallationService.SYSTEM_ACTOR,
            "http://speaches:8000/v1",
            "whisper",
            "sk-stt",
            "en",
            null);
  }

  @Test
  void aSkippedTranscriptionModelLeavesSpeechInputOffAndIsNamedAsSkipped() {
    when(steps.findAll()).thenReturn(List.of(mandatoryAdmin(), mandatorySignIn()));
    ArgumentCaptor<AuditEvent> events = ArgumentCaptor.forClass(AuditEvent.class);

    service(true).complete(CompletionSource.INSTALLATION_API);

    verify(modelRoles, never())
        .installTranscription(any(), anyString(), any(), any(), any(), any(), any());
    verify(audit, org.mockito.Mockito.atLeastOnce()).recordSystemProcessAction(events.capture());
    assertThat(events.getAllValues().getLast().after().get("skippedSteps").toString())
        .contains("TRANSCRIPTION_MODEL");
  }

  @Test
  void withoutSpeechInputTheStepIsNotListedAndASavedOneHoldsNothingUp() {
    when(steps.findAll())
        .thenReturn(
            List.of(
                mandatoryAdmin(),
                mandatorySignIn(),
                record(InstallationStep.TRANSCRIPTION_MODEL, TRANSCRIPTION, null, false)));
    InstallationService service = service(false);

    InstallationOverview overview = service.overview();

    assertThat(overview.steps())
        .extracting(InstallationOverview.StepState::step)
        .doesNotContain(InstallationStep.TRANSCRIPTION_MODEL)
        .contains(InstallationStep.MAIL, InstallationStep.BRANDING);
    assertThat(overview.completable()).isTrue();

    ArgumentCaptor<AuditEvent> events = ArgumentCaptor.forClass(AuditEvent.class);
    service.complete(CompletionSource.INSTALLATION_API);

    verify(modelRoles, never())
        .installTranscription(any(), anyString(), any(), any(), any(), any(), any());
    verify(audit, org.mockito.Mockito.atLeastOnce()).recordSystemProcessAction(events.capture());
    assertThat(events.getAllValues().getLast().after().get("skippedSteps").toString())
        .doesNotContain("TRANSCRIPTION_MODEL");
  }

  @Test
  void withoutSpeechInputTheStepCannotBeSavedCheckedOrSkipped() {
    InstallationService service = service(false);

    assertThatThrownBy(
            () ->
                service.save(
                    new StepInput.TranscriptionModel(
                        "http://speaches:8000/v1", "whisper", null, null)))
        .isInstanceOf(ValidationException.class)
        .hasMessageContaining("OPAA_FEATURES_SPEECH_INPUT_ENABLED");
    assertThatThrownBy(() -> service.check(InstallationStep.TRANSCRIPTION_MODEL))
        .isInstanceOf(ValidationException.class);
    assertThatThrownBy(() -> service.skip(InstallationStep.TRANSCRIPTION_MODEL))
        .isInstanceOf(ValidationException.class);
    verify(steps, never()).save(any());
    verify(rules, never()).toStored(any(), any(), any());
  }

  @Test
  void withoutSpeechInputAnAnswerIgnoresTheTranscriptionModel() {
    StepChecks checks = passingChecksOverStoredSteps(TRANSCRIPTION);

    InstallationOverview completed =
        service(false, checks)
            .applyAnswers(
                List.of(
                    new StepInput.FirstAdmin("it@stadt.example", "IT", "Passwort-2026-lang"),
                    new StepInput.SignIn(StepInput.SignInMode.LOCAL_ONLY, null),
                    new StepInput.TranscriptionModel(
                        "http://speaches:8000/v1", "whisper", null, null)),
                CompletionSource.ANSWER_FILE_API);

    assertThat(completed.pending()).isFalse();
    verify(checks, never()).check(eq(InstallationStep.TRANSCRIPTION_MODEL), any(), any(), any());
    verify(rules, never()).toStored(any(StepInput.TranscriptionModel.class), any(), any());
    verify(modelRoles, never())
        .installTranscription(any(), anyString(), any(), any(), any(), any(), any());
  }

  private InstallationService service(boolean speechInput) {
    return service(speechInput, mock(StepChecks.class));
  }

  private InstallationService service(boolean speechInput, StepChecks checks) {
    return service(
        new OfferedSteps(
            new FeatureFlags(
                new MockEnvironment()
                    .withProperty("opaa.features.speech-input.enabled", "" + speechInput)),
            false),
        checks);
  }
}
