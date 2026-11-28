/**
 * One indexing run: the {@link io.opaa.indexing.job.IndexingJob} row and lifecycle, its protocol,
 * status, what ends a run early, recovery and schedule codec. Lowest package next to {@code chunk};
 * {@code spi} and {@code run} use it, never the other way round.
 */
package io.opaa.indexing.job;
