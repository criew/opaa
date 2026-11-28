package io.opaa.directory.sync.connector;

import io.opaa.security.CredentialsEncryptor;
import io.opaa.security.EncryptedCredentials;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/**
 * JPA converter for {@link DirectoryConnector#getClientSecret()} (ADR-0064), using the same
 * encryptor as {@code SourceCredentialsConverter}. Write fails hard, read fails soft: an
 * undecryptable value reads as {@code null} with a warning that contains no part of it, so list,
 * delete and re-store keep working. {@link ProviderDirectoryClient} and {@link
 * DirectoryConnectorService#probe} must check for {@code null} and never sign in without a secret.
 */
@Converter(autoApply = false)
public class DirectoryConnectorSecretConverter
    implements AttributeConverter<EncryptedCredentials, String> {

  private final CredentialsEncryptor credentialsEncryptor;

  public DirectoryConnectorSecretConverter(CredentialsEncryptor credentialsEncryptor) {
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
