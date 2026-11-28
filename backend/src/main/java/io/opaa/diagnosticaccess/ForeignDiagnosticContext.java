package io.opaa.diagnosticaccess;

import io.opaa.api.types.DiagnosticTargetKind;
import java.util.Set;
import java.util.UUID;

/**
 * The vetted rights context a diagnosis runs in. {@code searchableLibraryIds} excludes every
 * diagnosegesperrte library; the locked set itself is not exposed, as it would reveal whether the
 * target may read a locked library (Leitplanke (e)). {@code permissionSnapshot} is the stable,
 * sorted rendering of both sets for the protocol entry (Leitplanke (f)).
 */
public record ForeignDiagnosticContext(
    UUID organizationId,
    DiagnosticTargetKind targetKind,
    Set<UUID> searchableLibraryIds,
    String permissionSnapshot) {}
