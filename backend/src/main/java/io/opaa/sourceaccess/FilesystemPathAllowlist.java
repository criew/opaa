package io.opaa.sourceaccess;

import java.nio.file.Path;
import java.util.List;

/**
 * Enforces the {@code FILESYSTEM} source type's path allowlist (ADR-0018 Entscheidung 6): {@code
 * sourcePath} must resolve beneath a base directory in {@link
 * FilesystemAllowlistSettings#allowlist()}; an empty allowlist disables the type. Checked at
 * library creation/update, at run time and when the indexing core re-reads a stored document, since
 * the allowlist can narrow later.
 */
public class FilesystemPathAllowlist {

  private final List<Path> baseDirectories;

  public FilesystemPathAllowlist(FilesystemAllowlistSettings properties) {
    this.baseDirectories =
        properties.allowlist().stream().map(base -> Path.of(base).normalize()).toList();
  }

  /** Whether the operator has configured at least one base directory. */
  public boolean isConfigured() {
    return !baseDirectories.isEmpty();
  }

  /**
   * Whether {@code sourcePath}, after normalisation (so a {@code ../} traversal segment cannot
   * lexically escape a base directory), resolves underneath one of the configured base directories.
   * Symlinks are deliberately not resolved here - the allowlist is a lexical boundary on the
   * configured path, not a guarantee about what a symlink inside an allowed directory might point
   * at. Always {@code false} for a {@code null} path or an empty allowlist.
   */
  public boolean isAllowed(String sourcePath) {
    if (sourcePath == null || baseDirectories.isEmpty()) {
      return false;
    }
    Path normalized = Path.of(sourcePath).normalize();
    return baseDirectories.stream().anyMatch(normalized::startsWith);
  }
}
