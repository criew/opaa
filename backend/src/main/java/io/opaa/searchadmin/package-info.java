/**
 * Read-only operational view of retrieval (ADR-0065, Entscheidung 8): model roles, search paths,
 * index state and the pipeline's own protocol for one test question. Writes only protocol entries
 * (audit for profile runs, {@code io.opaa.diagnosticaccess} for "Sicht als"); observes, never
 * reproduces, the pipeline.
 */
package io.opaa.searchadmin;
