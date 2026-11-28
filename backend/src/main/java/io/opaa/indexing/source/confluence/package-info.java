/**
 * Access layer for Confluence (ADR-0023): the port {@link
 * io.opaa.indexing.source.confluence.ConfluenceClient} with one adapter per edition, the
 * credential-free edition detection and the shared HTTP helper. Everything above works on the
 * edition-independent model; edition differences belong into the adapter.
 */
package io.opaa.indexing.source.confluence;
