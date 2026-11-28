package io.opaa.mail;

/**
 * Published by {@link MailSettingsService} inside the transaction of every administrative change to
 * {@code mail_settings} (ADR-0033 Entscheidung 10), not for status writes. Its only listener is
 * {@link MailSettingsService} {@code AFTER_COMMIT}, which replaces the snapshot; {@link
 * MailSenderProvider} keys its transport on the snapshot identity instead of listening.
 */
public record MailSettingsChangedEvent() {}
