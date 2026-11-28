package io.opaa.library;

import io.opaa.indexing.spi.ConnectorData;
import io.opaa.knowledge.SourceType;
import java.net.URI;

/**
 * Parameters for {@link KnowledgeLibraryService#updateLibrary}, the domain counterpart of {@code
 * LibraryUpdateRequest}; {@code null} means "not sent, unchanged" for every field.
 *
 * @param sourceType accepted only when equal to the library's own
 * @param schedule present (even {@code DISABLED}) replaces the stored one as a whole
 */
public record LibraryUpdate(
    String name,
    String description,
    SourceType sourceType,
    String sourcePath,
    URI sourceUrl,
    String sourceCredentials,
    LibraryScheduleUpdate schedule,
    ConnectorData sourceSettings) {}
