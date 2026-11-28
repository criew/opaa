package io.opaa.revision;

import io.opaa.api.types.AccessAsOfObjectType;
import io.opaa.api.types.AccessAsOfSource;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * One page of the Stichtagsauskunft about one object (ADR-0036 Entscheidung 8), naming its gaps:
 * before {@code retentionCutoff} intervals are deleted, and {@code sourcesNotCovered} lists rights
 * sources without history for the window. An empty answer is never proof that nobody had access.
 */
public record AccessAsOfResult(
    AccessAsOfObjectType objectType,
    UUID objectId,
    String objectName,
    Instant from,
    Instant to,
    Instant retentionCutoff,
    boolean beyondRetention,
    List<AccessAsOfSource> sourcesNotCovered,
    List<AccessAsOfEntry> entries,
    int page,
    int size,
    long totalElements,
    int totalPages) {}
