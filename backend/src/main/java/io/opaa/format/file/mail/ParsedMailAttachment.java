package io.opaa.format.file.mail;

import java.nio.file.Path;

/**
 * One extracted attachment in a temporary file that {@link MailDocumentFormat} must delete after
 * routing. {@code fileName} is never blank; {@code tempFile} is {@code null} only inside a reader for
 * a merely counted attachment, never in {@link ParsedMailMessage#attachments()}.
 */
record ParsedMailAttachment(String fileName, Path tempFile) {}
