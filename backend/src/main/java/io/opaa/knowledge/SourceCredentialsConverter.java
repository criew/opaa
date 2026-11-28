package io.opaa.knowledge;

import io.opaa.security.CredentialsEncryptor;
import io.opaa.security.EncryptedCredentials;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/**
 * JPA converter for a {@link KnowledgeLibrary}'s source credentials and push secret (ADR-0018,
 * Entscheidung 4, ADR-0064), a Spring bean. Writes encrypt for the library and fail hard ({@code
 * 503}); reads never decrypt, so an undecryptable row never fails a load, and {@link
 * KnowledgeLibrary#getSourceCredentials()} decrypts later. A loaded value is written back as
 * stored.
 */
@Converter(autoApply = false)
public class SourceCredentialsConverter
    implements AttributeConverter<EncryptedCredentials, String> {

  private final CredentialsEncryptor credentialsEncryptor;

  public SourceCredentialsConverter(CredentialsEncryptor credentialsEncryptor) {
    this.credentialsEncryptor = credentialsEncryptor;
  }

  @Override
  public String convertToDatabaseColumn(EncryptedCredentials attribute) {
    return attribute == null ? null : attribute.toColumn(credentialsEncryptor);
  }

  @Override
  public EncryptedCredentials convertToEntityAttribute(String dbData) {
    return EncryptedCredentials.loaded(dbData, credentialsEncryptor);
  }
}
