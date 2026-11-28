package io.opaa.library;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.opaa.api.types.SystemRole;
import io.opaa.asset.AssetGrantService;
import io.opaa.asset.AssetOwnerNames;
import io.opaa.asset.AssetShellService;
import io.opaa.asset.AssetSuccessionSource;
import io.opaa.asset.AssetTypes;
import io.opaa.asset.AssetVisibilityHistoryService;
import io.opaa.asset.OwnerOnlyRule;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.auth.CurrentUser;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import io.opaa.connection.ConnectorReleaseService;
import io.opaa.connection.LibraryConnectionService;
import io.opaa.connection.PrivateLibraryConnections;
import io.opaa.connection.profile.OwnAddressDrafts;
import io.opaa.indexing.chunk.FullTextChunkStore;
import io.opaa.indexing.chunk.VectorChunkStore;
import io.opaa.indexing.chunk.VectorStoreWriter;
import io.opaa.indexing.credentials.LibrarySourceConnectionResolver;
import io.opaa.indexing.job.IndexingJobRepository;
import io.opaa.indexing.job.IndexingJobService;
import io.opaa.indexing.registry.TestSourceConnectors;
import io.opaa.indexing.source.confluence.ConfluenceConnectionService;
import io.opaa.indexing.source.rss.RssFeedStateRepository;
import io.opaa.indexing.spi.FullSyncRhythm;
import io.opaa.indexing.spi.FullSyncRhythmSettingRepository;
import io.opaa.indexing.spi.SourceSyncStateRepository;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.LibraryAccessService;
import io.opaa.knowledge.LibraryFolderRepository;
import io.opaa.knowledge.LibraryStorageQuotaService;
import io.opaa.metadata.EmbeddingRateEstimator;
import io.opaa.permission.AssetGrantRepository;
import io.opaa.permission.AssetOwnershipHistoryService;
import io.opaa.permission.CapabilityService;
import io.opaa.permission.GroupSubjectDirectory;
import io.opaa.permission.PermissionHistoryService;
import io.opaa.sourceaccess.FilesystemPathAllowlist;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.ai.embedding.BatchingStrategy;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.context.ApplicationEventPublisher;

/**
 * A {@link KnowledgeLibraryService} over mocks only, with an owner in an organization of its own
 * that the user repository knows. The mocks a test stubs or verifies are fields.
 */
final class MockedKnowledgeLibraryService {

  final KnowledgeLibraryRepository libraryRepository;
  final DocumentRepository documentRepository = mock(DocumentRepository.class);
  final AssetGrantRepository grantRepository = mock(AssetGrantRepository.class);
  final LibraryAccessService accessService = mock(LibraryAccessService.class);
  final ConnectorReleaseService connectorRelease = mock(ConnectorReleaseService.class);
  final VectorStore vectorStore = mock(VectorStore.class);
  final VectorStoreWriter vectorStoreWriter = mock(VectorStoreWriter.class);
  final FilesystemPathAllowlist filesystemAllowlist = mock(FilesystemPathAllowlist.class);
  final IndexingJobRepository indexingJobRepository = mock(IndexingJobRepository.class);
  final UUID ownerId = UUID.randomUUID();
  final CurrentUser ownerCaller;
  final KnowledgeLibraryService service;

  MockedKnowledgeLibraryService(KnowledgeLibraryRepository libraryRepository) {
    this.libraryRepository = libraryRepository;
    UserRepository userRepository = mock(UserRepository.class);
    AssetGrantService grantService = mock(AssetGrantService.class);
    AuditEventRecorder auditEventRecorder = mock(AuditEventRecorder.class);
    ApplicationEventPublisher eventPublisher = mock(ApplicationEventPublisher.class);
    VectorChunkStore vectorChunkStore =
        new VectorChunkStore(
            vectorStore,
            mock(EmbeddingModel.class),
            mock(BatchingStrategy.class),
            vectorStoreWriter,
            mock(FullTextChunkStore.class),
            new EmbeddingRateEstimator(4.0),
            2048);
    service =
        new KnowledgeLibraryService(
            mock(AssetSuccessionSource.class),
            libraryRepository,
            new AssetOwnerNames(userRepository, mock(GroupSubjectDirectory.class)),
            mock(CapabilityService.class),
            documentRepository,
            grantService,
            new AssetShellService(
                new AssetTypes(List.of(new KnowledgeLibraryAssetType())),
                grantService,
                grantRepository,
                mock(AssetOwnershipHistoryService.class),
                mock(PermissionHistoryService.class),
                mock(AssetVisibilityHistoryService.class),
                auditEventRecorder,
                eventPublisher),
            accessService,
            auditEventRecorder,
            vectorChunkStore,
            indexingJobRepository,
            mock(IndexingJobService.class),
            Clock.systemDefaultZone(),
            mock(LibraryStorageQuotaService.class),
            mock(LibraryExternalAccessService.class),
            mock(LibraryFolderRepository.class),
            eventPublisher,
            TestSourceConnectors.connectors()
                .filesystemAllowlist(filesystemAllowlist)
                .rssFeedStateRepository(mock(RssFeedStateRepository.class))
                .sourceSyncStateRepository(mock(SourceSyncStateRepository.class))
                .confluenceConnectionService(mock(ConfluenceConnectionService.class))
                .registry(),
            new LibrarySourceConnectionResolver(),
            mock(LibraryConnectionService.class),
            connectorRelease,
            OwnAddressDrafts.over(TestSourceConnectors.connectors().registry(), libraryRepository),
            mock(OwnerOnlyRule.class),
            new FullSyncRhythm(mock(FullSyncRhythmSettingRepository.class)),
            mock(PrivateLibraryConnections.class));

    UUID organizationId = UUID.randomUUID();
    User owner = new User("subject", "issuer", "owner@example.com", "Owner");
    owner.setOrganizationId(organizationId);
    when(userRepository.findById(ownerId)).thenReturn(Optional.of(owner));
    ownerCaller = CurrentUser.of(ownerId, organizationId, SystemRole.USER, "Owner");
  }
}
