package io.opaa.llm.rerank;

import io.opaa.llm.OptionalRoleStatusProvider;

/**
 * The rerank role's status for the administration pages, answered from stored endpoint and last known
 * state without a network call; implemented by {@link RerankModelRole}.
 */
@FunctionalInterface
public interface RerankRoleStatusProvider extends OptionalRoleStatusProvider {}
