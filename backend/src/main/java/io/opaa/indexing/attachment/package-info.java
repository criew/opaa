/**
 * What a caller hands the shared attachment path (ADR-0022, Entscheidung 8): {@link
 * io.opaa.indexing.attachment.AttachmentSource}s, an {@link
 * io.opaa.indexing.attachment.AttachmentAccess}, limits and outcomes. The path itself, {@code
 * AttachmentIndexer}, lies in {@code document}. Knows only the protocol sink of {@code job}.
 */
package io.opaa.indexing.attachment;
