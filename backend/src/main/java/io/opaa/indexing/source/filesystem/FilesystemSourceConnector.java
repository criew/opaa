package io.opaa.indexing.source.filesystem;

import static io.opaa.indexing.spi.ConnectorChecks.blankToNull;
import static io.opaa.indexing.spi.ConnectorChecks.unreachable;

import io.opaa.common.ValidationException;
import io.opaa.indexing.spi.ConnectorData;
import io.opaa.indexing.spi.OriginalAccess;
import io.opaa.indexing.spi.SourceConnectionTestResult;
import io.opaa.indexing.spi.SourceConnector;
import io.opaa.indexing.spi.SourceConnectorDescriptor;
import io.opaa.indexing.spi.SourceSettings;
import io.opaa.knowledge.Document;
import io.opaa.knowledge.DocumentContent;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.ServedContentTypes;
import io.opaa.knowledge.SourceType;
import io.opaa.sourceaccess.FilesystemPathAllowlist;
import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * A directory on the server (ADR-0018). {@link FilesystemPathAllowlist} is the security boundary
 * (Entscheidung 6): empty disables the type; save and test check against it first, and a test only
 * opens the directory. An original is served only while its real path lies under {@code sourcePath}
 * and inside the current allowlist. Settings: {@link FilesystemSourceSettings}.
 */
public class FilesystemSourceConnector implements SourceConnector, OriginalAccess {

  /** The type key this connector serves. */
  public static final SourceType TYPE = SourceType.of("FILESYSTEM");

  private static final Logger log = LoggerFactory.getLogger(FilesystemSourceConnector.class);

  private static final SourceConnectorDescriptor DESCRIPTOR =
      SourceConnectorDescriptor.localRun(TYPE, "Dateisystem");

  private static final String DISABLED =
      "sourceType FILESYSTEM ist deaktiviert: der Betrieb hat keine Verzeichnisse für"
          + " Dateisystem-Bibliotheken freigegeben";
  private static final String OUTSIDE_ALLOWLIST =
      "sourcePath liegt außerhalb der vom Betrieb freigegebenen Verzeichnisse. Die"
          + " freigegebenen Basisverzeichnisse teilt die Systemverwaltung mit.";
  private static final String FORBIDDEN_FIELDS =
      "sourceUrl und sourceCredentials sind für sourceType FILESYSTEM nicht" + " zulässig";

  private final FilesystemPathAllowlist allowlist;

  public FilesystemSourceConnector(FilesystemPathAllowlist allowlist) {
    this.allowlist = allowlist;
  }

  @Override
  public SourceConnectorDescriptor descriptor() {
    return DESCRIPTOR;
  }

  @Override
  public Optional<DocumentContent> openOriginal(
      Document document, KnowledgeLibrary library, SourceSettings settings) {
    Path file = fileWithinConfiguredDirectory(document, library);
    if (file == null || !Files.isRegularFile(file)) {
      return Optional.empty();
    }
    return Optional.of(
        new DocumentContent(
            file,
            document.getFileName(),
            ServedContentTypes.forFile(document.getContentType(), file)));
  }

  /**
   * {@code document}'s file, resolved with {@link Path#toRealPath}, when it lies underneath the
   * library's resolved {@code sourcePath}; {@code null} otherwise, also for a file that is gone.
   */
  private Path fileWithinConfiguredDirectory(Document document, KnowledgeLibrary library) {
    if (document.getFilePath() == null || library.getSourcePath() == null) {
      return null;
    }
    if (!allowlist.isAllowed(library.getSourcePath())) {
      return null;
    }
    Path candidate = resolveReal(Path.of(document.getFilePath()));
    Path configuredDirectory = resolveReal(Path.of(library.getSourcePath()));
    if (candidate == null || configuredDirectory == null) {
      return null;
    }
    return candidate.startsWith(configuredDirectory) ? candidate : null;
  }

  private static Path resolveReal(Path path) {
    try {
      return path.toRealPath();
    } catch (IOException e) {
      return null;
    }
  }

  @Override
  public Set<String> settingsKeys() {
    return FilesystemSourceSettings.KEYS;
  }

  @Override
  public ConnectorData readSettings(ConnectorData requested) {
    return FilesystemSourceSettings.of(requested).toData();
  }

  @Override
  public Map<String, Object> settingsState(KnowledgeLibrary library, ConnectorData stored) {
    return Map.of(
        FilesystemSourceSettings.EXCLUDE_PATTERNS,
        FilesystemSourceSettings.of(stored).excludePatterns());
  }

  @Override
  public SourceSettings validate(SourceSettings requested) {
    String sourcePath = requested.sourcePath();
    if (sourcePath == null) {
      throw new ValidationException("sourcePath ist erforderlich, wenn sourceType FILESYSTEM ist");
    }
    if (!sourcePath.startsWith("/")) {
      throw new ValidationException("sourcePath muss ein absoluter Pfad sein");
    }
    if (requested.sourceUrl() != null || requested.sourceCredentials() != null) {
      throw new ValidationException(FORBIDDEN_FIELDS);
    }
    requireAllowed(sourcePath);
    return requested;
  }

  private void requireAllowed(String sourcePath) {
    if (!allowlist.isConfigured()) {
      throw new ValidationException(DISABLED);
    }
    if (!allowlist.isAllowed(sourcePath)) {
      throw new ValidationException(OUTSIDE_ALLOWLIST);
    }
  }

  /**
   * Opens the directory only: no walk, no file read, no count. Checks absoluteness with {@link
   * Path#isAbsolute()}.
   */
  @Override
  public SourceConnectionTestResult testConnection(SourceSettings settings, ConnectorData stored) {
    String sourcePath = blankToNull(settings.sourcePath());
    if (sourcePath == null) {
      throw new ValidationException("sourcePath ist erforderlich, wenn sourceType FILESYSTEM ist");
    }
    if (blankToNull(settings.sourceUrl()) != null
        || blankToNull(settings.sourceCredentials()) != null) {
      throw new ValidationException(FORBIDDEN_FIELDS);
    }
    if (!Path.of(sourcePath).isAbsolute()) {
      throw new ValidationException("sourcePath muss ein absoluter Pfad sein");
    }
    requireAllowed(sourcePath);

    Path directory = Path.of(sourcePath);
    if (!Files.exists(directory)) {
      return unreachable("Das Verzeichnis existiert nicht.");
    }
    if (!Files.isDirectory(directory)) {
      return unreachable("Der angegebene Pfad ist kein Verzeichnis.");
    }
    if (!Files.isReadable(directory)) {
      return unreachable("Das Verzeichnis ist für den Server nicht lesbar.");
    }
    try (DirectoryStream<Path> ignored = Files.newDirectoryStream(directory)) {
      return new SourceConnectionTestResult(true, "Verzeichnis erreichbar.", null);
    } catch (IOException e) {
      log.warn("Filesystem source test failed to read {}: {}", sourcePath, e.getMessage());
      return unreachable("Das Verzeichnis konnte nicht gelesen werden.");
    }
  }
}
