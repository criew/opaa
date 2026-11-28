package io.opaa.retrieval;

import io.opaa.api.types.RetrievalStageName;

/**
 * What one candidate list contributed to a candidate's {@link RetrievalStageName#RANK_FUSION}
 * score; only lists counting towards the verdict's value appear. {@code rank} is 1-based, {@code
 * value} in the fusion method's unit.
 */
public record FusionContribution(String listLabel, int rank, double value) {}
