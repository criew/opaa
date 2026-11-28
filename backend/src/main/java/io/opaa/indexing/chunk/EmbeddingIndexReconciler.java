package io.opaa.indexing.chunk;

import io.opaa.indexing.chunk.EmbeddingIndexRecord.Run;
import io.opaa.indexing.chunk.EmbeddingIndexRecord.RunKind;
import io.opaa.indexing.chunk.EmbeddingIndexRecord.RunStatus;
import io.opaa.indexing.chunk.EmbeddingIndexState.Snapshot;
import io.opaa.instance.CurrentInstance;
import io.opaa.llm.embedding.EmbeddingInfo;
import io.opaa.llm.embedding.EmbeddingInfoService;
import io.opaa.llm.embedding.EmbeddingModelAdministration;
import io.opaa.llm.embedding.EmbeddingModelInstalledEvent;
import java.time.Clock;
import java.time.Instant;
import java.util.Objects;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Compares the installed embedding model with the one the vector index was built with, at start
 * after registration and before serving, and after every later installation; never refuses the
 * start. Runs under {@link VectorIndexSchema#lockSchemaChanges}, and only an instance of the newest
 * live version changes table or record (ADR-0053, Entscheidung 8). A model matching neither column
 * gets a new generation and a stale index; generations never share a column (ADR-0061, Entscheidung
 * 2). An empty table is resized in place.
 */
@Component
public class EmbeddingIndexReconciler implements SmartLifecycle {

  private static final Logger log = LoggerFactory.getLogger(EmbeddingIndexReconciler.class);

  static final String TARGET_CHANGED_MESSAGE =
      "Abgebrochen: Das konfigurierte Embedding-Modell hat sich seit dem Start geändert.";

  static final String NO_LONGER_STALE_MESSAGE =
      "Abgebrochen: Der Index entspricht wieder dem konfigurierten Embedding-Modell.";

  private final EmbeddingIndexState state;
  private final EmbeddingIndexStore store;
  private final VectorIndexSchema schema;
  private final EmbeddingInfoService embeddingInfoService;
  private final EmbeddingModelAdministration modelAdministration;
  private final Clock clock;
  private final CurrentInstance currentInstance;
  private final TransactionTemplate transactions;
  private volatile boolean running;

  public EmbeddingIndexReconciler(
      EmbeddingIndexState state,
      EmbeddingIndexStore store,
      VectorIndexSchema schema,
      EmbeddingInfoService embeddingInfoService,
      EmbeddingModelAdministration modelAdministration,
      Clock clock,
      CurrentInstance currentInstance,
      PlatformTransactionManager transactionManager) {
    this.state = state;
    this.store = store;
    this.schema = schema;
    this.embeddingInfoService = embeddingInfoService;
    this.modelAdministration = modelAdministration;
    this.clock = clock;
    this.currentInstance = currentInstance;
    this.transactions = new TransactionTemplate(transactionManager);
  }

  @Override
  public void start() {
    if (embeddingInfoService.getEmbeddingInfo().installed()) {
      reconcile();
    } else {
      log.info(
          "No embedding model is installed: there is no vector table yet; indexing, upload and"
              + " search answer with a notice until one is set");
    }
    running = true;
  }

  /** Reconciles the index of a model this instance installed while running. */
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  void onEmbeddingModelInstalled(EmbeddingModelInstalledEvent event) {
    if (running) {
      reconcile();
    }
  }

  /**
   * Reconciles at once when a switch of a version that does not know generations left its target
   * generation behind, so writers and the vector search of this version need no restart. Called
   * after the index record changed, outside any transaction and outside the column exclusion.
   */
  public void adoptSwitchedTargetGeneration() {
    if (running && store.switchedTargetGeneration().isPresent()) {
      log.info("A switch of a previous version left its target generation behind; reconciling");
      reconcile();
    }
  }

  @Override
  public void stop() {
    running = false;
  }

  @Override
  public boolean isRunning() {
    return running;
  }

  @Override
  public int getPhase() {
    return CurrentInstance.REGISTERED_PHASE + 1;
  }

  public void reconcile() {
    EmbeddingInfo info = embeddingInfoService.getEmbeddingInfo();
    if (!info.installed()) {
      return;
    }
    EmbeddingIdentity configured =
        new EmbeddingIdentity(info.model(), info.baseUrl(), info.dimensions(), info.generation());
    state.exclusively(
        () -> {
          state.replace(
              transactions.execute(
                  status -> {
                    schema.lockSchemaChanges();
                    return currentInstance.runsNewestVersion()
                        ? reconcile(configured)
                        : asRecorded(configured);
                  }));
          return null;
        });
  }

  /**
   * The index as the record of the newest version describes it, without any change; an index nobody
   * recorded yet counts as built with the configured model.
   */
  private Snapshot asRecorded(EmbeddingIdentity configured) {
    log.info(
        "A newer version runs next to this instance; the vector index is taken as recorded,"
            + " without reconciling it");
    return store
        .load()
        .map(record -> new Snapshot(record.current(), configured, record.target()))
        .orElse(new Snapshot(configured, configured, null));
  }

  private Snapshot reconcile(EmbeddingIdentity configured) {
    Optional<EmbeddingIndexRecord> recorded = store.loadForUpdate();
    EmbeddingIndexRecord stored =
        recorded.orElse(new EmbeddingIndexRecord(configured, null, Run.NONE));
    Integer columnDimensions = schema.columnDimensions(EmbeddingIndexState.EMBEDDING_COLUMN);

    if (columnDimensions == null || !schema.hasChunks()) {
      if (columnDimensions != null
          && columnDimensions != -1
          && columnDimensions != configured.dimensions()) {
        schema.resizeEmptyEmbeddingColumn(configured.dimensions());
      }
      if (columnDimensions != null) {
        schema.dropTargetColumn();
      }
      modelAdministration.dropPrevious();
      return current(stored, configured, NO_LONGER_STALE_MESSAGE);
    }

    int indexDimensions = columnDimensions == -1 ? configured.dimensions() : columnDimensions;
    EmbeddingIdentity built =
        recorded.isPresent()
            ? new EmbeddingIdentity(
                stored.current().model(),
                stored.current().baseUrl(),
                indexDimensions,
                stored.current().generation())
            : indexDimensions == configured.dimensions()
                ? configured
                : new EmbeddingIdentity(null, null, indexDimensions, configured.generation());
    Optional<Long> orphaned =
        recorded.isPresent() ? store.switchedTargetGeneration() : Optional.empty();
    if (orphaned.isPresent()
        && orphaned.get() == configured.generation()
        && Objects.equals(built.model(), configured.model())
        && built.dimensions() == configured.dimensions()) {
      built = built.withGeneration(configured.generation());
    }

    if (built.sameModelAs(configured)) {
      if (schema.columnDimensions(EmbeddingIndexState.TARGET_COLUMN) != null) {
        long withoutVector = schema.chunksWithout(EmbeddingIndexState.EMBEDDING_COLUMN);
        schema.dropTargetColumn();
        if (withoutVector > 0) {
          log.warn(
              "The configured embedding model matches the index again; {} chunk(s) newly written"
                  + " or rewritten with another text while it was stale have no vector and are"
                  + " found by the full-text search only",
              withoutVector);
        }
      }
      modelAdministration.dropPrevious();
      return current(stored, configured, NO_LONGER_STALE_MESSAGE);
    }

    EmbeddingIdentity target = stored.target();
    Integer targetDimensions = schema.columnDimensions(EmbeddingIndexState.TARGET_COLUMN);
    Run run = stored.run();
    boolean targetKept =
        target != null
            && target.sameModelAs(configured)
            && targetDimensions != null
            && targetDimensions == configured.dimensions();
    if (!targetKept) {
      // The row names neither column: its own generation, shared by the new target column only.
      configured = configured.withGeneration(modelAdministration.renumber());
      schema.recreateTargetColumn(configured.dimensions());
      run = endIfRunning(run, TARGET_CHANGED_MESSAGE);
    }
    log.warn(
        "The vector index was built with embedding model {} ({} dimensions), but {} ({} dimensions)"
            + " is configured: the vector search is suspended until the index has been re-embedded"
            + " from the administration",
        built.model() == null ? "(unknown)" : built.model(),
        built.dimensions(),
        configured.model(),
        configured.dimensions());
    store.save(new EmbeddingIndexRecord(built, configured, run));
    return new Snapshot(built, configured, configured);
  }

  /**
   * The index matches the configuration: no target, a running re-embedding has nothing left to do;
   * a refill keeps running.
   */
  private Snapshot current(
      EmbeddingIndexRecord stored, EmbeddingIdentity configured, String endMessage) {
    Run run =
        stored.run().kindOrReembed() == RunKind.REFILL
            ? stored.run()
            : endIfRunning(stored.run(), endMessage);
    store.save(new EmbeddingIndexRecord(configured, null, run));
    return new Snapshot(configured, configured, null);
  }

  private Run endIfRunning(Run run, String message) {
    return run.running() ? run.ended(RunStatus.CANCELLED, Instant.now(clock), message) : run;
  }
}
