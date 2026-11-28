package io.opaa.diagnosticaccess;

import java.util.List;

/**
 * What an executing callback hands back: the displayed hit identifiers (the only part reaching the
 * protocol, Leitplanke (f)) and the caller's {@code presentation}, which is never persisted
 * (Leitplanke (j)).
 */
public record ForeignDiagnosticFindings<T>(List<String> hitRefs, T presentation) {}
