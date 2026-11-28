/**
 * The authorisation and logging model for "Sicht als" in the search diagnosis (ADR-0065,
 * Leitplanken (a)-(j)): befugnis, Diagnosesperre, the single execution path {@link
 * io.opaa.diagnosticaccess.ForeignDiagnosticContextService} and the protocol with its read paths
 * and non-switchable 12-month retention. The protocol table has the ownership separation of {@code
 * audit_log} (ADR-0015).
 */
package io.opaa.diagnosticaccess;
