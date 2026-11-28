package io.opaa.library;

import io.opaa.api.types.ExternalAccessState;
import java.time.Instant;
import java.util.UUID;

/**
 * A library's Fremdzugangsfreigabe as the API shows it, plus setter display name and token count.
 *
 * @param setByDisplayName {@code null} when the account no longer exists; the audit entry is
 *     binding
 * @param tokenCount a number, never names, persons or usage (ADR-0035)
 */
public record LibraryExternalAccess(
    UUID libraryId,
    ExternalAccessState state,
    Instant expiresAt,
    Instant setAt,
    String setByDisplayName,
    long tokenCount,
    int maxReleaseDays) {}
