package io.opaa.library;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.opaa.api.types.AssetRole;
import io.opaa.auth.CurrentUser;
import io.opaa.common.ConflictException;
import io.opaa.indexing.job.IndexingJobRepository;
import io.opaa.indexing.job.JobStatus;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.LibraryAccessService;
import io.opaa.knowledge.SourceType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Unit-level coverage of the #433 delete lock: {@link KnowledgeLibraryService#deleteLibrary}
 * rejects deleting a library with a {@link JobStatus#RUNNING} indexing job, mirroring the pattern
 * {@link KnowledgeLibraryServiceFilesystemAllowlistTest} uses to keep pure decision logic fast and
 * independent of a real Postgres/Testcontainers context. {@link
 * KnowledgeLibraryServiceIntegrationTest#cannotDeleteALibraryWhileAnIndexingRunIsRunningButCanOnceItFinishes}
 * covers the same behaviour against the real schema.
 */
class KnowledgeLibraryServiceDeleteLockTest {

  private KnowledgeLibraryService libraryService;
  private KnowledgeLibraryRepository libraryRepository;
  private LibraryAccessService accessService;
  private IndexingJobRepository indexingJobRepository;
  private UUID ownerId;
  private CurrentUser ownerCaller;
  private KnowledgeLibrary library;

  @BeforeEach
  void setUp() {
    MockedKnowledgeLibraryService mocks =
        new MockedKnowledgeLibraryService(
            mock(KnowledgeLibraryRepository.class, CALLS_REAL_METHODS));
    libraryService = mocks.service;
    libraryRepository = mocks.libraryRepository;
    accessService = mocks.accessService;
    indexingJobRepository = mocks.indexingJobRepository;
    ownerId = mocks.ownerId;
    ownerCaller = mocks.ownerCaller;
    UUID organizationId = ownerCaller.organizationId();
    DocumentRepository documentRepository = mocks.documentRepository;
    when(mocks.grantRepository.findByAssetTypeAndAssetId(eq(KnowledgeLibrary.ASSET_TYPE), any()))
        .thenReturn(List.of());

    library =
        KnowledgeLibrary.ownedByUser(
            organizationId,
            "Laufende Indizierung",
            null,
            ownerId,
            SourceType.UPLOAD,
            null,
            null,
            null);
    when(libraryRepository.findByIdAndOrganizationId(library.getId(), organizationId))
        .thenReturn(Optional.of(library));
    when(accessService.requireRole(library, ownerId, false, AssetRole.OWNER))
        .thenReturn(AssetRole.OWNER);
    when(documentRepository.countByLibraryId(library.getId())).thenReturn(0L);
  }

  @Test
  void deleteLibraryRejectsWithConflictWhileAnIndexingRunIsRunning() {
    when(indexingJobRepository.existsByStatusAndLibraryIdAndOrganizationId(
            JobStatus.RUNNING, library.getId(), library.getOrganizationId()))
        .thenReturn(true);

    assertThatThrownBy(() -> libraryService.deleteLibrary(library.getId(), ownerCaller))
        .isInstanceOf(ConflictException.class)
        .satisfies(
            ex -> {
              assertThat(ex.getMessage()).contains("indiziert");
            });
  }

  @Test
  void deleteLibrarySucceedsWithoutARunningIndexingJob() {
    when(indexingJobRepository.existsByStatusAndLibraryIdAndOrganizationId(
            JobStatus.RUNNING, library.getId(), library.getOrganizationId()))
        .thenReturn(false);

    libraryService.deleteLibrary(library.getId(), ownerCaller);
  }
}
