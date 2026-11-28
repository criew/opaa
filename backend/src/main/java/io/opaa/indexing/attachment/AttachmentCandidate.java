package io.opaa.indexing.attachment;

import io.opaa.format.SupportedDocumentFormats;
import io.opaa.knowledge.DocumentRepository;

/**
 * An attachment link an {@link AttachmentProfile} found on an RSS detail page.
 *
 * @param url the download URL, also the identity ({@code file_path}) for deduplication per library
 * @param suggestedFileName best-effort name; for {@link AttachmentProfile#GSB} it may lack an
 *     extension, which the caller resolves from the {@code Content-Type} on download
 */
public record AttachmentCandidate(String url, String suggestedFileName) {}
