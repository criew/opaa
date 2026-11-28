package io.opaa.diagnosticaccess;

import io.opaa.api.types.DiagnosticTargetKind;
import java.util.UUID;

/**
 * A request to run a diagnosis in a foreign rights context. {@code targetUserId} and {@code
 * justification} belong to {@link DiagnosticTargetKind#USER}; {@code profileGroupId} to {@link
 * DiagnosticTargetKind#PERMISSION_PROFILE}, an identifier carrying no personal data, from which the
 * library set is resolved. {@link ForeignDiagnosticContextService} rejects a request mixing the two
 * kinds.
 */
public record ForeignDiagnosticRequest(
    DiagnosticTargetKind targetKind,
    UUID targetUserId,
    UUID profileGroupId,
    String testQuestion,
    String justification) {

  public static ForeignDiagnosticRequest forUser(
      UUID targetUserId, String testQuestion, String justification) {
    return new ForeignDiagnosticRequest(
        DiagnosticTargetKind.USER, targetUserId, null, testQuestion, justification);
  }

  public static ForeignDiagnosticRequest forProfile(UUID profileGroupId, String testQuestion) {
    return new ForeignDiagnosticRequest(
        DiagnosticTargetKind.PERMISSION_PROFILE, null, profileGroupId, testQuestion, null);
  }
}
