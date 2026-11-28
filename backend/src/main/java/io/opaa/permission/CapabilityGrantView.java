package io.opaa.permission;

/**
 * One {@link CapabilityGrant} with the display name of its subject, for the administration
 * overview.
 *
 * @param subjectName {@code null} for {@code ALL_ACCOUNTS} and for a subject no longer resolvable
 */
public record CapabilityGrantView(CapabilityGrant grant, String subjectName) {}
