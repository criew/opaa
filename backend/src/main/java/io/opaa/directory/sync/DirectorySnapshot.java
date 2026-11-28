package io.opaa.directory.sync;

import java.time.Instant;
import java.util.List;
import java.util.Objects;

/**
 * A single successful read of the directory's state ({@link DirectoryClient#fetchSnapshot}); an
 * unreachable directory throws {@link DirectoryUnavailableException} instead. An empty {@link
 * #groups()} list is valid but treated specially by {@link DirectorySyncService}.
 *
 * @param accounts every account with its state, or {@code null} from a connector that reports no
 *     account status (then no account is locked or unlocked); an empty list aborts the run.
 */
public record DirectorySnapshot(
    Instant fetchedAt, List<DirectoryGroup> groups, List<DirectoryAccount> accounts) {

  public DirectorySnapshot {
    Objects.requireNonNull(fetchedAt, "fetchedAt must not be null");
    groups = groups == null ? List.of() : List.copyOf(groups);
    accounts = accounts == null ? null : List.copyOf(accounts);
  }

  /** A snapshot of a directory whose connector reports no account status. */
  public DirectorySnapshot(Instant fetchedAt, List<DirectoryGroup> groups) {
    this(fetchedAt, groups, null);
  }

  public boolean reportsAccounts() {
    return accounts != null;
  }
}
