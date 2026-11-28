package io.opaa.metadata;

import java.util.List;

/**
 * The "Metadatenfelder" section of a library's settings: its fields with value lists, the
 * Kontextpraefix-Wirkstellen of the core fields, the documents waiting for the
 * Kontextpraefix-Nachlauf (a hint; a system administrator starts it) and the running schema
 * changes.
 */
public record LibraryMetadataFieldOverview(
    List<LibraryMetadataFieldDefinition> fields,
    CoreContextPrefixSettings coreContextPrefix,
    long documentsAwaitingContextPrefixRerun,
    List<LibraryMetadataSchemaChangeView> pendingSchemaChanges) {}
