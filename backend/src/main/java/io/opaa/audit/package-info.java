/**
 * The append-only audit trail and the separately held actor pseudonym mapping. Writes go through
 * {@link io.opaa.audit.AuditLogService#record}; nothing updates or deletes an entry (see {@link
 * io.opaa.audit.AuditLogRepository}). Reads go through {@link io.opaa.audit.AuditQueryService}
 * (ADR-0068) or the person's own self-disclosure. Rows leave only by the monthly retention deletion
 * of whole expired partitions ({@link io.opaa.audit.AuditRetentionDeletionService}).
 */
package io.opaa.audit;
