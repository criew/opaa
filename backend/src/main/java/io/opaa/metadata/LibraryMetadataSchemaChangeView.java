package io.opaa.metadata;

import io.opaa.api.types.LibraryMetadataSchemaChangeKind;
import java.util.UUID;

/**
 * One running schema change of a library (ADR-0024).
 *
 * @param valueCode the retired list value; {@code null} for a field deletion
 * @param targetCode the mapping target; {@code null} means "leer"
 */
public record LibraryMetadataSchemaChangeView(
    UUID id,
    LibraryMetadataSchemaChangeKind kind,
    String fieldKey,
    String valueCode,
    String targetCode,
    long processedDocuments,
    long remainingDocuments,
    String correlationRef) {}
