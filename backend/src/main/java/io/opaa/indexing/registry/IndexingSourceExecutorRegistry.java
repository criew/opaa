package io.opaa.indexing.registry;

import io.opaa.indexing.spi.SourceConnectorDescriptor;
import io.opaa.indexing.spi.SourceIndexingExecutor;
import io.opaa.knowledge.SourceType;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Resolves the {@link SourceIndexingExecutor} of a {@link SourceType} (ADR-0017, Entscheidung 3) from
 * the executor beans. Startup fails unless exactly the types whose connector declares an indexing
 * run are served.
 */
public class IndexingSourceExecutorRegistry {

  private final Map<SourceType, SourceIndexingExecutor> executorsByType;

  public IndexingSourceExecutorRegistry(
      List<SourceIndexingExecutor> executors, SourceConnectorRegistry connectors) {
    this.executorsByType =
        executors.stream()
            .collect(
                Collectors.toUnmodifiableMap(
                    SourceIndexingExecutor::sourceType, Function.identity()));
    Set<SourceType> runBased = new HashSet<>();
    connectors.descriptors().stream()
        .filter(SourceConnectorDescriptor::indexingRun)
        .forEach(descriptor -> runBased.add(descriptor.type()));
    if (!runBased.equals(executorsByType.keySet())) {
      throw new IllegalStateException(
          "SourceIndexingExecutor beans serve "
              + executorsByType.keySet()
              + " but the connectors with an indexing run are "
              + runBased);
    }
  }

  /** The executor registered for {@code sourceType}, empty for a type without a run. */
  public Optional<SourceIndexingExecutor> find(SourceType sourceType) {
    return Optional.ofNullable(executorsByType.get(sourceType));
  }
}
