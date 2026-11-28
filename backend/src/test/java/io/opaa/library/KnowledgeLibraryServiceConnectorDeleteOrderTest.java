package io.opaa.library;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.opaa.api.types.AssetRole;
import io.opaa.auth.CurrentUser;
import io.opaa.indexing.job.JobStatus;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.LibraryAccessService;
import io.opaa.test.SourceTypes;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.Filter;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Unit-level coverage of #636, item 1: {@link KnowledgeLibraryService#deleteLibrary}'s
 * connector-library bulk cleanup must delete the document rows before the vector store chunks, not
 * the reverse - mirrors {@link KnowledgeLibraryServiceDeleteLockTest}'s pattern of mocking every
 * dependency to keep this fast and independent of a real Postgres/Testcontainers context.
 *
 * <p>The reverse order (chunks first, then rows - the state before this fix) leaves a window: a
 * concurrently RUNNING indexing job for the same library can write new chunks and have its
 * conditional status-transition UPDATE ({@code DocumentRepository#markIndexedFromSource}) still
 * find the row - because {@code deleteLibrary} had not deleted it yet - after which those
 * freshly-written chunks are never caught by the already-completed bulk chunk delete and survive as
 * orphans. Deleting the rows first closes the window (see the reasoning in {@code deleteLibrary}
 * itself): any conditional UPDATE racing against this method's own row deletion either sees the row
 * already gone (and self-cleans its own chunks per #632) or blocks on the row lock until this
 * method commits and then sees the row gone too - there is no interleaving left where a chunk write
 * can land after the bulk chunk delete already ran while the row still appeared to exist to the
 * writer.
 *
 * <p>The chunk delete is also deferred to after commit - {@link
 * #vectorStoreDeleteRunsOnlyAfterTheEnclosingTransactionCommits} and {@link
 * #aRolledBackDeleteNeverTouchesTheVectorStoreAtAll} drive {@link
 * TransactionSynchronizationManager} directly, the same way a real {@code @Transactional} AOP proxy
 * would, without needing a Testcontainers-backed transaction manager.
 */
class KnowledgeLibraryServiceConnectorDeleteOrderTest {

  private KnowledgeLibraryService libraryService;
  private DocumentRepository documentRepository;
  private VectorStore vectorStore;
  private UUID ownerId;
  private CurrentUser ownerCaller;
  private KnowledgeLibrary library;

  @BeforeEach
  void setUp() {
    MockedKnowledgeLibraryService mocks =
        new MockedKnowledgeLibraryService(
            mock(KnowledgeLibraryRepository.class, CALLS_REAL_METHODS));
    libraryService = mocks.service;
    documentRepository = mocks.documentRepository;
    vectorStore = mocks.vectorStore;
    ownerId = mocks.ownerId;
    ownerCaller = mocks.ownerCaller;
    UUID organizationId = ownerCaller.organizationId();
    KnowledgeLibraryRepository libraryRepository = mocks.libraryRepository;
    LibraryAccessService accessService = mocks.accessService;
    when(mocks.grantRepository.findByAssetTypeAndAssetId(eq(KnowledgeLibrary.ASSET_TYPE), any()))
        .thenReturn(List.of());
    when(mocks.vectorStoreWriter.tableExists()).thenReturn(true);
    when(mocks.indexingJobRepository.existsByStatusAndLibraryIdAndOrganizationId(
            eq(JobStatus.RUNNING), any(), any()))
        .thenReturn(false);

    library =
        KnowledgeLibrary.ownedByUser(
            organizationId,
            "Konnektor-Bibliothek",
            null,
            ownerId,
            SourceTypes.FILESYSTEM,
            "/tmp/does-not-matter",
            null,
            null);
    when(libraryRepository.findByIdAndOrganizationId(library.getId(), organizationId))
        .thenReturn(Optional.of(library));
    when(accessService.requireRole(library, ownerId, false, AssetRole.OWNER))
        .thenReturn(AssetRole.OWNER);
    // A non-empty connector library - the branch deleteLibrary reorders.
    when(documentRepository.countByLibraryId(library.getId())).thenReturn(3L);
    when(documentRepository.deleteByLibraryId(library.getId())).thenReturn(3L);
  }

  // Mirrors VectorChunkStore#deleteByLibraryId's own filter construction, so assertions here
  // compare against the actual Filter.Expression the helper builds rather than a raw delete
  // string.
  private static Filter.Expression libraryIdFilter(UUID libraryId) {
    return new FilterExpressionBuilder().eq("library_id", libraryId.toString()).build();
  }

  @AfterEach
  void tearDown() {
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.clearSynchronization();
    }
  }

  @Test
  void deleteLibraryDeletesDocumentRowsBeforeVectorStoreChunksForANonEmptyConnectorLibrary() {
    // No active transaction synchronization here (no @Transactional AOP proxy in a plain unit
    // test) - deleteAfterCommit's fallback runs its cleanup immediately, so the row-then-chunk
    // order is still observable synchronously.
    libraryService.deleteLibrary(library.getId(), ownerCaller);

    InOrder order = inOrder(documentRepository, vectorStore);
    order.verify(documentRepository).deleteByLibraryId(library.getId());
    order.verify(vectorStore).delete(libraryIdFilter(library.getId()));
  }

  @Test
  void vectorStoreDeleteRunsOnlyAfterTheEnclosingTransactionCommits() {
    // Drives TransactionSynchronizationManager directly to simulate the @Transactional AOP proxy
    // deleteLibrary actually runs under in production.
    TransactionSynchronizationManager.initSynchronization();

    libraryService.deleteLibrary(library.getId(), ownerCaller);

    verify(documentRepository).deleteByLibraryId(library.getId());
    // The row delete already ran, but the chunk delete must not have - it is only registered to
    // run once this transaction actually commits.
    verify(vectorStore, never()).delete(any(Filter.Expression.class));

    TransactionSynchronizationManager.getSynchronizations()
        .forEach(synchronization -> synchronization.afterCommit());

    verify(vectorStore).delete(libraryIdFilter(library.getId()));
  }

  @Test
  void aRolledBackDeleteNeverTouchesTheVectorStoreAtAll() {
    // The scenario the fix exists for: had the chunk delete run eagerly (the old behaviour),
    // a rollback after it would leave the document rows behind (rolled back too) with no backing
    // chunks - permanently unfindable, since the next indexing run's checksum-based dedup would
    // skip them as unchanged. Simulated here by never invoking afterCommit at all, the same way a
    // real rollback never would.
    TransactionSynchronizationManager.initSynchronization();

    libraryService.deleteLibrary(library.getId(), ownerCaller);
    TransactionSynchronizationManager.clearSynchronization();

    verify(vectorStore, never()).delete(any(Filter.Expression.class));
  }
}
