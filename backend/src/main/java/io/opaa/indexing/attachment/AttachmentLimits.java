package io.opaa.indexing.attachment;

/**
 * Attachment limits per parent as plain values; {@link AttachmentProperties#limits()} is the
 * default.
 *
 * @param maxSizeBytes the maximum bytes read from one {@link AttachmentSource.Download}; a {@link
 *     AttachmentSource.LocalFile} was bounded by whoever produced it
 */
public record AttachmentLimits(int maxPerParent, long maxSizeBytes) {}
