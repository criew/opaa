package io.opaa.mail;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * One template's effective content plus its delivered default, for the administration API.
 *
 * @param source whether the effective content is a stored override or the delivered default
 * @param defaultBodyHtml the delivered fragment inside the branded frame, placeholders intact
 */
public record MailTemplateView(
    MailTemplateKey key,
    String locale,
    String subject,
    String bodyPlain,
    String bodyHtml,
    Source source,
    List<String> placeholders,
    String defaultSubject,
    String defaultBodyPlain,
    String defaultBodyHtml,
    Instant updatedAt,
    UUID updatedBy) {

  /** Where the effective content of a template comes from. */
  public enum Source {
    /** A stored {@code mail_templates} row an administrator saved. */
    DATABASE,
    /** The German text delivered with the release; no stored row exists. */
    DEFAULT
  }
}
