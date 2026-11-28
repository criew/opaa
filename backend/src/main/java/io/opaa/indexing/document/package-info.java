/**
 * The one ingestion path of every source and upload: {@link
 * io.opaa.indexing.document.DocumentIngestService#ingest}, plus attachments via {@link
 * io.opaa.indexing.document.AttachmentIndexer}. {@code spi}, {@code run} and {@code maintenance}
 * depend on this package, never the other way round.
 */
package io.opaa.indexing.document;
