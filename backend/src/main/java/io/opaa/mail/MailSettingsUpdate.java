package io.opaa.mail;

import io.opaa.api.types.MailEncryption;

/**
 * The administrable SMTP fields as one replacement, handed from {@code
 * SystemMailSettingsController} to {@link MailSettingsService}.
 *
 * @param password {@code null} or {@link MailSettingsService#PASSWORD_MASK} keeps the stored
 *     password, an empty string clears it, anything else replaces it
 */
public record MailSettingsUpdate(
    boolean enabled,
    String host,
    Integer port,
    String username,
    String password,
    MailEncryption encryption,
    String fromAddress,
    String fromName) {}
