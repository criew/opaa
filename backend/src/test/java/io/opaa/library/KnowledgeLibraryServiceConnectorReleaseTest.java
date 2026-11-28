package io.opaa.library;

import static io.opaa.library.LibraryUpdateBuilder.libraryUpdate;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.opaa.api.types.AssetRole;
import io.opaa.auth.CurrentUser;
import io.opaa.common.AccessDeniedException;
import io.opaa.connection.ConnectorReleaseService;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.SourceType;
import io.opaa.sourceaccess.FilesystemPathAllowlist;
import io.opaa.test.SourceTypes;
import java.net.URI;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * A stored connector library pointed at another origin is a new target: the person changing it
 * needs the connector release of its type, like for a new library. A change within the same origin
 * keeps the target and asks for nothing.
 */
class KnowledgeLibraryServiceConnectorReleaseTest {

  private static final String STORED_URL = "https://dateien.example.org/akten/";

  private KnowledgeLibraryService libraryService;
  private KnowledgeLibraryRepository libraryRepository;
  private ConnectorReleaseService connectorRelease;
  private FilesystemPathAllowlist filesystemAllowlist;
  private UUID ownerId;
  private CurrentUser ownerCaller;
  private KnowledgeLibrary library;

  @BeforeEach
  void setUp() {
    MockedKnowledgeLibraryService mocks =
        new MockedKnowledgeLibraryService(mock(KnowledgeLibraryRepository.class));
    libraryService = mocks.service;
    libraryRepository = mocks.libraryRepository;
    connectorRelease = mocks.connectorRelease;
    filesystemAllowlist = mocks.filesystemAllowlist;
    ownerId = mocks.ownerId;
    ownerCaller = mocks.ownerCaller;
    when(libraryRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
    when(mocks.grantRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
    when(mocks.accessService.effectiveRole(any(), any(), anyBoolean())).thenReturn(AssetRole.OWNER);
  }

  private void storeLibrary(SourceType type, String path, String url) {
    library =
        KnowledgeLibrary.ownedByUser(
            ownerCaller.organizationId(), "Akten", null, ownerId, type, path, url, null);
    when(libraryRepository.findByIdAndOrganizationId(library.getId(), ownerCaller.organizationId()))
        .thenReturn(Optional.of(library));
    when(libraryRepository.requireInOrganization(library.getId(), ownerCaller.organizationId()))
        .thenReturn(library);
    when(libraryRepository.findById(library.getId())).thenReturn(Optional.of(library));
    doThrow(new AccessDeniedException("Ihnen fehlt das Anlegerecht", "CAPABILITY_REQUIRED"))
        .when(connectorRelease)
        .requireCreatable(eq(ownerCaller), eq(type), eq(null));
  }

  // regression guard for #3358 (1): a MANAGER without the release must not open a new origin
  @Test
  void aNewOriginNeedsTheConnectorRelease() {
    storeLibrary(SourceTypes.HTTP_DIRECTORY, null, STORED_URL);

    assertThatThrownBy(
            () ->
                libraryService.updateLibrary(
                    library.getId(),
                    libraryUpdate("Akten")
                        .sourceUrl(URI.create("https://fremd.example.net/akten/"))
                        .build(),
                    ownerCaller))
        .isInstanceOf(AccessDeniedException.class)
        .hasMessage("Ihnen fehlt das Anlegerecht");
    assertThat(library.getSourceUrl()).isEqualTo(STORED_URL);
  }

  @Test
  void aNewPathOnTheSameOriginNeedsNoRelease() {
    storeLibrary(SourceTypes.HTTP_DIRECTORY, null, STORED_URL);

    libraryService.updateLibrary(
        library.getId(),
        libraryUpdate("Akten")
            .sourceUrl(URI.create("https://dateien.example.org/akten/2026/"))
            .build(),
        ownerCaller);

    assertThat(library.getSourceUrl()).isEqualTo("https://dateien.example.org/akten/2026/");
    verify(connectorRelease, never()).requireCreatable(any(), any(), any());
  }

  // regression guard for #3358 (1): a directory library's origin is its path
  @Test
  void aNewDirectoryNeedsTheConnectorRelease() {
    when(filesystemAllowlist.isConfigured()).thenReturn(true);
    when(filesystemAllowlist.isAllowed(any())).thenReturn(true);
    storeLibrary(SourceTypes.FILESYSTEM, "/data/akten", null);

    assertThatThrownBy(
            () ->
                libraryService.updateLibrary(
                    library.getId(),
                    libraryUpdate("Akten").sourcePath("/data/personal").build(),
                    ownerCaller))
        .isInstanceOf(AccessDeniedException.class);
    assertThat(library.getSourcePath()).isEqualTo("/data/akten");
  }

  @Test
  void aRenameNeedsNoRelease() {
    storeLibrary(SourceTypes.HTTP_DIRECTORY, null, STORED_URL);

    libraryService.updateLibrary(library.getId(), libraryUpdate("Akten 2026").build(), ownerCaller);

    assertThat(library.getName()).isEqualTo("Akten 2026");
    verify(connectorRelease, never()).requireCreatable(any(), any(), any());
  }
}
