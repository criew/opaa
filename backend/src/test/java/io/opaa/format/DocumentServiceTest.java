package io.opaa.format;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import io.opaa.format.shared.ParserLimitExceededException;
import io.opaa.format.shared.ParserLimitProperties;
import io.opaa.test.ProductionDocumentFormats;
import io.opaa.test.UnreadableDirectory;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFileAttributeView;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class DocumentServiceTest {

  private final DocumentService service = new DocumentService();
  private final SupportedDocumentFormats supportedFormats =
      ProductionDocumentFormats.supportedFormats();

  @TempDir Path tempDir;

  // A PDF's magic string alone ("%PDF-") is enough for Tika's own magic-byte detection to report
  // application/pdf, without a fully valid PDF structure.
  private static final String PDF_MAGIC_BYTES = "%PDF-1.4\n%mock-pdf-body-for-magic-byte-detection";

  @Test
  void discoverFilesFindsSupported() throws IOException {
    Files.writeString(tempDir.resolve("readme.md"), "# Hello");
    Files.writeString(tempDir.resolve("notes.txt"), "Some notes");
    // Binary garbage that Tika cannot resolve to any of the accepted content types.
    Files.write(
        tempDir.resolve("data.csv"), new byte[] {(byte) 0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3});

    var discovered = service.discoverFiles(tempDir, supportedFormats);

    assertThat(discovered.supported())
        .extracting(p -> p.getFileName().toString())
        .containsExactlyInAnyOrder("readme.md", "notes.txt");
    // The rejected file is handed back, not swallowed by the filter.
    assertThat(discovered.rejected())
        .extracting(p -> p.getFileName().toString())
        .containsOnly("data.csv");
    assertThat(discovered.totalFound()).isEqualTo(3);
    assertThat(discovered.mismatches()).isEmpty();
  }

  @Test
  void discoverFilesHandlesNestedDirectories() throws IOException {
    Path subDir = tempDir.resolve("subdir");
    Files.createDirectory(subDir);
    Files.writeString(subDir.resolve("deep.md"), "# Deep");
    Files.writeString(tempDir.resolve("top.txt"), "Top");

    assertThat(service.discoverFiles(tempDir, supportedFormats).supported()).hasSize(2);
  }

  @Test
  void discoverFilesFailsInsteadOfSilentlyReportingAnEmptyBestandForANonexistentDir() {
    // a missing directory (unmounted network share, moved/renamed source) must fail
    // the run, not look like a genuinely empty - but successful - source;
    // StaleDocumentCleanupService
    // would otherwise read that as "every document vanished" and delete the whole library.
    Path nonexistent = tempDir.resolve("nonexistent");

    assertThatThrownBy(() -> service.discoverFiles(nonexistent, supportedFormats))
        .isInstanceOf(IOException.class)
        .hasMessageContaining(nonexistent.toString());
  }

  @Test
  void discoverFilesFailsWhenThePathIsAFileNotADirectory() throws IOException {
    Path file = tempDir.resolve("not-a-directory.txt");
    Files.writeString(file, "content");

    assertThatThrownBy(() -> service.discoverFiles(file, supportedFormats))
        .isInstanceOf(IOException.class);
  }

  @Test
  void discoverFilesLeavesExcludedEntriesOutAndNeverEntersAnExcludedDirectory() throws IOException {
    Files.writeString(tempDir.resolve("top.txt"), "Top");
    Files.writeString(tempDir.resolve("skip.txt"), "Skip");
    Path archive = Files.createDirectories(tempDir.resolve("archiv").resolve("alt"));
    Files.writeString(archive.resolve("old.txt"), "Old");
    List<Path> asked = new ArrayList<>();

    var discovered =
        service.discoverFiles(
            tempDir,
            supportedFormats,
            (relative, directory) -> {
              asked.add(relative);
              return relative.equals(Path.of("archiv")) || relative.equals(Path.of("skip.txt"));
            });

    assertThat(discovered.supported())
        .extracting(p -> p.getFileName().toString())
        .containsExactly("top.txt");
    assertThat(discovered.rejected()).isEmpty();
    assertThat(discovered.unreadable()).isEmpty();
    assertThat(asked).doesNotContain(Path.of("archiv", "alt"), Path.of("archiv", "alt", "old.txt"));
  }

  @Test
  void discoverFilesDoesNotReportAnExcludedUnreadableDirectory() throws IOException {
    Files.writeString(tempDir.resolve("top.txt"), "Top");
    Path locked = Files.createDirectory(tempDir.resolve("gesperrt"));
    Files.writeString(locked.resolve("hidden.txt"), "Hidden");

    DocumentService.DiscoveredFiles discovered;
    try (UnreadableDirectory ignored = UnreadableDirectory.of(locked)) {
      discovered =
          service.discoverFiles(
              tempDir,
              supportedFormats,
              (relative, directory) -> relative.equals(Path.of("gesperrt")));
    }

    assertThat(discovered.supported())
        .extracting(p -> p.getFileName().toString())
        .containsExactly("top.txt");
    assertThat(discovered.unreadable()).isEmpty();
  }

  @Test
  void discoverFilesSkipsAnUnreadableSubdirectoryAndReportsIt() throws IOException {
    // regression guard for #2124: one unlistable subdirectory must not abort the whole walk
    Files.writeString(tempDir.resolve("top.txt"), "Top");
    Path readable = Files.createDirectory(tempDir.resolve("lesbar"));
    Files.writeString(readable.resolve("deep.md"), "# Deep");
    Path locked = Files.createDirectory(tempDir.resolve("gesperrt"));
    Files.writeString(locked.resolve("hidden.txt"), "Hidden");

    DocumentService.DiscoveredFiles discovered;
    try (UnreadableDirectory ignored = UnreadableDirectory.of(locked)) {
      discovered = service.discoverFiles(tempDir, supportedFormats);
    }

    assertThat(discovered.supported())
        .extracting(p -> p.getFileName().toString())
        .containsExactlyInAnyOrder("top.txt", "deep.md");
    assertThat(discovered.unreadable()).containsExactly(locked);
    assertThat(discovered.rejected()).isEmpty();
  }

  @Test
  void discoverFilesFailsWhenTheDirectoryItselfCannotBeListed() throws IOException {
    // an unlistable root is not a source with zero documents - reporting it as such would let the
    // stale-document cleanup delete the whole library's content
    Path root = Files.createDirectory(tempDir.resolve("wurzel"));
    Files.writeString(root.resolve("a.txt"), "content");

    try (UnreadableDirectory ignored = UnreadableDirectory.of(root)) {
      assertThatThrownBy(() -> service.discoverFiles(root, supportedFormats))
          .isInstanceOf(IOException.class);
    }
  }

  @Test
  void discoverFilesReturnsEmptyForEmptyDir() throws IOException {
    var discovered = service.discoverFiles(tempDir, supportedFormats);

    assertThat(discovered.supported()).isEmpty();
    assertThat(discovered.rejected()).isEmpty();
  }

  // --- content decides, the extension is only a hint ------------------------------------

  @Test
  void discoverFilesAcceptsReadableContentDespiteAWrongExtension() throws IOException {
    // The core case content-based admission exists for: a real PDF mislabeled with an
    // unsupported extension is accepted, because Tika can read it perfectly well.
    Path file = tempDir.resolve("bescheid.csv");
    Files.writeString(file, PDF_MAGIC_BYTES, StandardCharsets.UTF_8);

    var discovered = service.discoverFiles(tempDir, supportedFormats);

    assertThat(discovered.supported()).containsExactly(file);
    assertThat(discovered.rejected()).isEmpty();
    assertThat(discovered.mismatches())
        .extracting(DocumentService.FormatMismatch::detectedExtension)
        .containsExactly(".pdf");
  }

  @Test
  void discoverFilesReportsNoMismatchWhenExtensionMatchesContent() throws IOException {
    Path file = tempDir.resolve("bescheid.pdf");
    Files.writeString(file, PDF_MAGIC_BYTES, StandardCharsets.UTF_8);

    var discovered = service.discoverFiles(tempDir, supportedFormats);

    assertThat(discovered.supported()).containsExactly(file);
    assertThat(discovered.mismatches()).isEmpty();
  }

  @Test
  void discoverFilesRejectsUnsupportedContentEvenWithASupportedLookingExtension()
      throws IOException {
    // A file wearing a supported extension whose content Tika cannot resolve to any accepted
    // type must still be rejected - the extension alone is never enough to accept it.
    Path file = tempDir.resolve("image.pdf");
    Files.write(file, new byte[] {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a});

    var discovered = service.discoverFiles(tempDir, supportedFormats);

    assertThat(discovered.rejected()).containsExactly(file);
    assertThat(discovered.supported()).isEmpty();
  }

  @Test
  void discoverFilesTreatsAFileItCannotReadAsUnsupported() throws IOException {
    // A file whose bytes cannot be read at all (permission-denied, or deleted between the walk and
    // the detection) counts as unsupported rather than failing the whole run with an IOException.
    Path file = tempDir.resolve("unlesbar.pdf");
    Files.writeString(file, PDF_MAGIC_BYTES, StandardCharsets.UTF_8);
    assumeTrue(
        Files.getFileStore(file).supportsFileAttributeView(PosixFileAttributeView.class),
        "needs POSIX permissions to make a file unreadable");
    Files.setPosixFilePermissions(file, Set.of());
    assumeTrue(!Files.isReadable(file), "needs a genuinely unreadable file, so not as root");

    var discovered = service.discoverFiles(tempDir, supportedFormats);

    assertThat(discovered.rejected()).containsExactly(file);
    assertThat(discovered.supported()).isEmpty();
  }

  @Test
  void parseDocumentExtractsTextFromMd() throws IOException {
    Path file = tempDir.resolve("test.md");
    Files.writeString(file, "# Title\n\nSome content here.");

    var result = service.parseDocument(file);

    assertThat(result).isNotEmpty();
    assertThat(result.getFirst().getText()).contains("Title");
    assertThat(result.getFirst().getText()).contains("Some content here");
  }

  /**
   * Regression guard: the fallback parses no embedded object, so a container cannot multiply the
   * text of one embedded document by listing it many times (a .doc's object pool, here a ZIP).
   */
  @Test
  void parseDocumentDoesNotParseEmbeddedDocuments() throws IOException {
    Path file = tempDir.resolve("container.zip");
    try (ZipOutputStream zip = new ZipOutputStream(Files.newOutputStream(file))) {
      zip.putNextEntry(new ZipEntry("innen.txt"));
      zip.write("Eingebetteter Text".getBytes(StandardCharsets.UTF_8));
      zip.closeEntry();
    }

    var result = service.parseDocument(file);

    assertThat(result).allSatisfy(doc -> assertThat(doc.getText()).doesNotContain("Eingebettet"));
  }

  @Test
  void parseDocumentStopsAtTheTextLimit() throws IOException {
    Path file = tempDir.resolve("lang.txt");
    Files.writeString(file, "Wort ".repeat(1_000));
    var limited = new DocumentService(new ParserLimitProperties(500, 0, 0, 0, 0, 0, 0, 0, 0, 0));

    assertThatThrownBy(() -> limited.parseDocument(file))
        .isInstanceOf(ParserLimitExceededException.class)
        .hasMessage("Extracted text exceeds the configured text character limit of 500");
    assertThat(service.parseDocument(file).getFirst().getText()).contains("Wort Wort");
  }

  @Test
  void parseDocumentExtractsTextFromTxt() throws IOException {
    Path file = tempDir.resolve("test.txt");
    Files.writeString(file, "Plain text content for testing.");

    var result = service.parseDocument(file);

    assertThat(result).isNotEmpty();
    assertThat(result.getFirst().getText()).contains("Plain text content");
  }

  @Test
  void parseDocumentReadsATextWithALongRunOfBlankLines() throws IOException {
    // regression guard: collapsing blank lines must not take stack depth per blank line
    Path file = tempDir.resolve("leerzeilen.txt");
    Files.writeString(file, "Anfang" + "\n".repeat(100_000) + "Ende");

    String text = service.parseDocument(file).getFirst().getText();

    assertThat(text).contains("Anfang").contains("Ende").doesNotContain("\n\n\n");
  }
}
