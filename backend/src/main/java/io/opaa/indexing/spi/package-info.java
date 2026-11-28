/**
 * The connector contract (ADR-0017, ADR-0018, ADR-0038): each source type is a {@link
 * io.opaa.indexing.spi.SourceConnector} bean in {@code indexing.source}, optional abilities further
 * interfaces of it; run-based types add a {@link io.opaa.indexing.spi.SourceIndexingExecutor}.
 * Removal goes through {@link io.opaa.indexing.spi.VanishedDocumentReconciler}. Builds on {@code
 * job}, {@code attachment} and {@code document}.
 */
package io.opaa.indexing.spi;
