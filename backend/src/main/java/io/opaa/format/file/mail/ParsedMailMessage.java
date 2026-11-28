package io.opaa.format.file.mail;

import java.time.Instant;
import java.util.List;

/**
 * Kopfdaten and body of one EML/MSG message. {@code subject}, {@code from}, {@code to} ("Name
 * &lt;address&gt;", joined with {@code "; "}) and {@code date} are {@code null} when absent or
 * unparsable; {@code bodyText} never contains attachment text; {@code attachments} are in message
 * order, each in its own temporary file.
 */
record ParsedMailMessage(
    String subject,
    String from,
    String to,
    Instant date,
    String bodyText,
    List<ParsedMailAttachment> attachments) {}
