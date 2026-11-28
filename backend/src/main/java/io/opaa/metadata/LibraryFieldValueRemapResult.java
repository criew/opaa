package io.opaa.metadata;

/**
 * What one Charge of a confirmed value mapping did (ADR-0024), with the correlation reference all
 * audit events of the mapping share.
 *
 * @param complete whether the list entry is gone; false means the run continues
 */
public record LibraryFieldValueRemapResult(
    long remappedDocuments,
    long clearedDocuments,
    String correlationRef,
    long remainingDocuments,
    boolean complete) {}
