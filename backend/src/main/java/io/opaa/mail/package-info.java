/**
 * The mail subsystem (ADR-0033 Entscheidung 10): runtime SMTP configuration, overridable and
 * resettable German templates, and a send that reports its outcome instead of raising. {@link
 * io.opaa.mail.MailService} is the single entry point for sending.
 */
package io.opaa.mail;
