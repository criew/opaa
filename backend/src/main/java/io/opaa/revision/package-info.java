/**
 * The revision's reading paths into the Rechtehistorie, today the Stichtagsauskunft (ADR-0036
 * Entscheidung 8). It composes {@code io.opaa.permission}, {@code io.opaa.library} and {@code
 * io.opaa.space}, which all depend on {@code io.opaa.audit}, so it sits above them ({@code
 * io.opaa.architecture.ModularArchitectureTest}). The access bar stays in {@code
 * io.opaa.audit.AuditAccessGate}, shared with the audit log funnel.
 */
package io.opaa.revision;
