/**
 * The run frame: every executor runs its body inside {@link
 * io.opaa.indexing.run.IndexingRunTemplate}, which owns progress, protocol, failure translation,
 * reconciliation and cost; a body only enumerates its source via {@link
 * io.opaa.indexing.run.IndexingRun}. Connectors call this package, never {@code
 * indexing.credentials} or {@code indexing.registry}.
 */
package io.opaa.indexing.run;
