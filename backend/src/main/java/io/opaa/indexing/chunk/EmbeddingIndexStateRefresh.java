package io.opaa.indexing.chunk;

import io.opaa.indexing.chunk.EmbeddingIndexState.Snapshot;
import io.opaa.instance.InvalidationBus;
import io.opaa.instance.InvalidationSubscriber;
import io.opaa.llm.embedding.EmbeddingInfo;
import io.opaa.llm.embedding.EmbeddingInfoService;
import io.opaa.llm.embedding.InstalledEmbeddingModel;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * Binds {@link EmbeddingIndexState} to the {@link InvalidationBus} (ADR-0053, Entscheidung 5): a
 * change of model row or index record on another instance makes this one re-read both, under the
 * same exclusion as a local switch; while the bus does not listen, at every bus check.
 */
@Component
class EmbeddingIndexStateRefresh implements InvalidationSubscriber {

  /** The topic the trigger on {@code embedding_index} announces. */
  static final String INVALIDATION_TOPIC = "embedding-index";

  private final EmbeddingIndexState state;
  private final EmbeddingIndexStore store;
  private final EmbeddingInfoService embeddingInfoService;
  private final EmbeddingIndexReconciler reconciler;

  EmbeddingIndexStateRefresh(
      EmbeddingIndexState state,
      EmbeddingIndexStore store,
      EmbeddingInfoService embeddingInfoService,
      EmbeddingIndexReconciler reconciler) {
    this.state = state;
    this.store = store;
    this.embeddingInfoService = embeddingInfoService;
    this.reconciler = reconciler;
  }

  @Override
  public Set<String> invalidationTopics() {
    return Set.of(INVALIDATION_TOPIC, InstalledEmbeddingModel.INVALIDATION_TOPIC);
  }

  @Override
  public void invalidateAll() {
    // read under the exclusion, so a switch of this instance cannot fall between read and replace
    state.exclusively(
        () -> {
          EmbeddingInfo info = embeddingInfoService.getEmbeddingInfo();
          store
              .load()
              .ifPresent(
                  record ->
                      state.replace(
                          new Snapshot(
                              record.current(),
                              info.installed() ? configuredOf(info) : configuredOf(record),
                              record.target())));
          return null;
        });
    reconciler.adoptSwitchedTargetGeneration();
  }

  private static EmbeddingIdentity configuredOf(EmbeddingInfo info) {
    return new EmbeddingIdentity(
        info.model(), info.baseUrl(), info.dimensions(), info.generation());
  }

  private static EmbeddingIdentity configuredOf(EmbeddingIndexRecord record) {
    return record.target() == null ? record.current() : record.target();
  }
}
