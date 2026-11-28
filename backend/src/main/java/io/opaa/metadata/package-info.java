/**
 * Document metadata schema (ADR-0024, ADR-0026): core fields Titel, Dokumentart, Datum/Stand with
 * value origins, library fields, vocabulary, model step, corrections, filter and Kontextpräfix.
 * Only {@link io.opaa.metadata.CoreMetadataExtractor} interprets. Above {@code knowledge}, below
 * {@code indexing}; needs from there are interfaces such as {@link
 * io.opaa.metadata.ChunkMetadataStore}.
 */
package io.opaa.metadata;
