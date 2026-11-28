package io.opaa.library;

import static io.opaa.library.LibraryCreationBuilder.libraryCreation;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.opaa.auth.CurrentUser;
import io.opaa.common.ValidationException;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.SourceType;
import io.opaa.sourceaccess.FilesystemPathAllowlist;
import io.opaa.test.SourceTypes;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Unit-level coverage of {@link KnowledgeLibraryService}'s FILESYSTEM allowlist enforcement (#484,
 * ADR-0018 Entscheidung 6) - specifically the "no allowlist configured at all" branch, which {@link
 * KnowledgeLibraryServiceIntegrationTest} cannot exercise itself without spinning up a second,
 * distinct Spring context (the shared integration test context's dev-profile allowlist is fixed at
 * {@code /data,/tmp} for the whole suite, see application.yml). Mocking {@link
 * FilesystemPathAllowlist} directly keeps this fast and avoids that extra context entirely.
 */
class KnowledgeLibraryServiceFilesystemAllowlistTest {

  private KnowledgeLibraryService libraryService;
  private FilesystemPathAllowlist filesystemAllowlist;
  private UUID ownerId;
  private CurrentUser ownerCaller;

  @BeforeEach
  void setUp() {
    MockedKnowledgeLibraryService mocks =
        new MockedKnowledgeLibraryService(mock(KnowledgeLibraryRepository.class));
    libraryService = mocks.service;
    filesystemAllowlist = mocks.filesystemAllowlist;
    ownerId = mocks.ownerId;
    ownerCaller = mocks.ownerCaller;
    when(mocks.libraryRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
    when(mocks.grantRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
  }

  @Test
  void createLibraryRejectsFilesystemSourceTypeWhenNoAllowlistIsConfigured() {
    when(filesystemAllowlist.isConfigured()).thenReturn(false);
    LibraryCreation request =
        libraryCreation("Verzeichnis", SourceTypes.FILESYSTEM)
            .sourcePath("/data/documents")
            .build();

    assertThatThrownBy(() -> libraryService.createLibrary(request, ownerCaller))
        .isInstanceOf(ValidationException.class);
  }

  @Test
  void createLibraryStillAcceptsUploadSourceTypeWhenNoAllowlistIsConfigured() {
    // The allowlist gates FILESYSTEM specifically - an operator who has configured none must not
    // accidentally lose every source type.
    when(filesystemAllowlist.isConfigured()).thenReturn(false);
    LibraryCreation request = libraryCreation("Uploads", SourceType.UPLOAD).build();

    LibraryDetail response = libraryService.createLibrary(request, ownerCaller);

    assertThat(response.library().getSourceType()).isEqualTo(SourceType.UPLOAD);
  }

  @Test
  void createLibraryRejectsFilesystemSourceTypeWithAPathOutsideAConfiguredAllowlist() {
    when(filesystemAllowlist.isConfigured()).thenReturn(true);
    when(filesystemAllowlist.isAllowed("/etc/shadow")).thenReturn(false);
    LibraryCreation request =
        libraryCreation("Verzeichnis", SourceTypes.FILESYSTEM).sourcePath("/etc/shadow").build();

    assertThatThrownBy(() -> libraryService.createLibrary(request, ownerCaller))
        .isInstanceOf(ValidationException.class);
  }

  @Test
  void createLibraryAcceptsFilesystemSourceTypeWithAPathInsideTheAllowlist() {
    when(filesystemAllowlist.isConfigured()).thenReturn(true);
    when(filesystemAllowlist.isAllowed("/srv/opaa/documents")).thenReturn(true);
    LibraryCreation request =
        libraryCreation("Verzeichnis", SourceTypes.FILESYSTEM)
            .sourcePath("/srv/opaa/documents")
            .build();

    LibraryDetail response = libraryService.createLibrary(request, ownerCaller);

    assertThat(response.library().getSourceType()).isEqualTo(SourceTypes.FILESYSTEM);
    assertThat(response.managementDetail().sourcePath()).isEqualTo("/srv/opaa/documents");
  }
}
