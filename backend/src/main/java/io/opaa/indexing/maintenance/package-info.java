/**
 * Work over the existing stock: pipeline re-index, context-prefix Nachlauf, core-metadata backfill,
 * removal of vanished documents, read-only audits. Resumable passes follow {@link
 * io.opaa.knowledge.DocumentBatchLoop}. {@code run} reaches the removals only through {@code
 * VanishedDocumentReconciler}, {@code io.opaa.metadata} the Nachlauf only via {@link
 * io.opaa.metadata.ContextPrefixBacklog}.
 */
package io.opaa.indexing.maintenance;
