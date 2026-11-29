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

import io.opaa.api.types.TextRecognitionConnectionType;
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
 * The text recognition model step hangs on the operation's switch {@code opaa.ocr.enabled}
 * (ADR-0060, Entscheidung 18): with it on, the completion switches the role on through the model
 * administration; with it off, the step is neither listed, saved, skipped nor completed, and a step
 * saved while it was on holds nothing up and is left out.
 */
class InstallationServiceTextRecognitionTest extends GatedInstallationStepTest {

  private static final String TEXT_RECOGNITION =
      "{\"connectionType\":\"DOCLING_SERVE\",\"baseUrl\":\"http://opaa-ocr:5001\"}";

  @BeforeEach
  void stubTheGatedStep() {
    when(rules.textRecognitionModelPayload(any()))
        .thenAnswer(call -> real.textRecognitionModelPayload(call.getArgument(0)));
  }

  @Test
  void theCompletionSwitchesTheCheckedTextRecognitionModelOnThroughTheAdministration() {
    when(steps.findAll())
        .thenReturn(
            List.of(
                mandatoryAdmin(),
                mandatorySignIn(),
                record(
                    InstallationStep.TEXT_RECOGNITION_MODEL, TEXT_RECOGNITION, "chiffrat", true)));
    when(rules.apiKey(InstallationStep.TEXT_RECOGNITION_MODEL, "chiffrat")).thenReturn("ocr-key");

    service(true).complete(CompletionSource.INSTALLATION_API);

    verify(modelRoles)
        .installTextRecognition(
            Organization.DEFAULT_ID,
            InstallationService.SYSTEM_ACTOR,
            TextRecognitionConnectionType.DOCLING_SERVE,
            "http://opaa-ocr:5001",
            null,
            "ocr-key");
  }

  @Test
  void aSkippedTextRecognitionModelLeavesTextRecognitionOffAndIsNamedAsSkipped() {
    when(steps.findAll()).thenReturn(List.of(mandatoryAdmin(), mandatorySignIn()));
    ArgumentCaptor<AuditEvent> events = ArgumentCaptor.forClass(AuditEvent.class);

    InstallationService service = service(true);
    assertThat(service.overview().steps())
        .extracting(InstallationOverview.StepState::step)
        .containsSubsequence(
            InstallationStep.TRANSCRIPTION_MODEL,
            InstallationStep.TEXT_RECOGNITION_MODEL,
            InstallationStep.MAIL);
    service.complete(CompletionSource.INSTALLATION_API);

    verify(modelRoles, never())
        .installTextRecognition(any(), anyString(), any(), any(), any(), any());
    verify(audit, org.mockito.Mockito.atLeastOnce()).recordSystemProcessAction(events.capture());
    assertThat(events.getAllValues().getLast().after().get("skippedSteps").toString())
        .contains("TEXT_RECOGNITION_MODEL");
  }

  @Test
  void withoutTheOperationsReleaseTheStepIsNotListedAndASavedOneHoldsNothingUp() {
    when(steps.findAll())
        .thenReturn(
            List.of(
                mandatoryAdmin(),
                mandatorySignIn(),
                record(InstallationStep.TEXT_RECOGNITION_MODEL, TEXT_RECOGNITION, null, false)));
    InstallationService service = service(false);

    InstallationOverview overview = service.overview();

    assertThat(overview.steps())
        .extracting(InstallationOverview.StepState::step)
        .doesNotContain(InstallationStep.TEXT_RECOGNITION_MODEL)
        .contains(InstallationStep.TRANSCRIPTION_MODEL, InstallationStep.MAIL);
    assertThat(overview.completable()).isTrue();

    ArgumentCaptor<AuditEvent> events = ArgumentCaptor.forClass(AuditEvent.class);
    service.complete(CompletionSource.INSTALLATION_API);

    verify(modelRoles, never())
        .installTextRecognition(any(), anyString(), any(), any(), any(), any());
    verify(audit, org.mockito.Mockito.atLeastOnce()).recordSystemProcessAction(events.capture());
    assertThat(events.getAllValues().getLast().after().get("skippedSteps").toString())
        .doesNotContain("TEXT_RECOGNITION_MODEL");
  }

  @Test
  void theSavedStepIsAuditedWithItsConnectionTypeAndTheModelOnlyForAVisionModel() {
    when(rules.toStored(any(), any(), any()))
        .thenReturn(new StepRules.Stored(TEXT_RECOGNITION, null))
        .thenReturn(
            new StepRules.Stored(
                "{\"connectionType\":\"OPENAI_VISION\",\"baseUrl\":\"http://vllm:8000/v1\","
                    + "\"model\":\"paddle-vl\"}",
                null));
    ArgumentCaptor<AuditEvent> events = ArgumentCaptor.forClass(AuditEvent.class);
    InstallationService service = service(true);

    service.save(
        new StepInput.TextRecognitionModel(
            TextRecognitionConnectionType.DOCLING_SERVE, "http://opaa-ocr:5001", null, null));
    service.save(
        new StepInput.TextRecognitionModel(
            TextRecognitionConnectionType.OPENAI_VISION, "http://vllm:8000/v1", "paddle-vl", null));

    verify(audit, org.mockito.Mockito.times(2)).recordSystemProcessAction(events.capture());
    assertThat(events.getAllValues().getFirst().after())
        .containsEntry("connectionType", "DOCLING_SERVE")
        .containsEntry("baseUrl", "http://opaa-ocr:5001")
        .doesNotContainKey("model");
    assertThat(events.getAllValues().getLast().after())
        .containsEntry("connectionType", "OPENAI_VISION")
        .containsEntry("model", "paddle-vl");
  }

  @Test
  void withoutTheOperationsReleaseTheStepCannotBeSavedCheckedOrSkipped() {
    InstallationService service = service(false);

    assertThatThrownBy(
            () ->
                service.save(
                    new StepInput.TextRecognitionModel(
                        TextRecognitionConnectionType.DOCLING_SERVE,
                        "http://opaa-ocr:5001",
                        null,
                        null)))
        .isInstanceOf(ValidationException.class)
        .hasMessageContaining("OPAA_OCR_ENABLED");
    assertThatThrownBy(() -> service.check(InstallationStep.TEXT_RECOGNITION_MODEL))
        .isInstanceOf(ValidationException.class);
    assertThatThrownBy(() -> service.skip(InstallationStep.TEXT_RECOGNITION_MODEL))
        .isInstanceOf(ValidationException.class);
    verify(steps, never()).save(any());
    verify(rules, never()).toStored(any(), any(), any());
  }

  @Test
  void withoutTheOperationsReleaseAnAnswerIgnoresTheTextRecognitionModel() {
    StepChecks checks = passingChecksOverStoredSteps(TEXT_RECOGNITION);

    InstallationOverview completed =
        service(false, checks)
            .applyAnswers(
                List.of(
                    new StepInput.FirstAdmin("it@stadt.example", "IT", "Passwort-2026-lang"),
                    new StepInput.SignIn(StepInput.SignInMode.LOCAL_ONLY, null),
                    new StepInput.TextRecognitionModel(
                        TextRecognitionConnectionType.DOCLING_SERVE,
                        "http://opaa-ocr:5001",
                        null,
                        "ocr-key")),
                CompletionSource.ANSWER_FILE_API);

    assertThat(completed.pending()).isFalse();
    verify(checks, never()).check(eq(InstallationStep.TEXT_RECOGNITION_MODEL), any(), any(), any());
    verify(rules, never()).toStored(any(StepInput.TextRecognitionModel.class), any(), any());
    verify(modelRoles, never())
        .installTextRecognition(any(), anyString(), any(), any(), any(), any());
  }

  private InstallationService service(boolean textRecognition) {
    return service(textRecognition, mock(StepChecks.class));
  }

  private InstallationService service(boolean textRecognition, StepChecks checks) {
    return service(
        new OfferedSteps(new FeatureFlags(new MockEnvironment()), textRecognition), checks);
  }
}
