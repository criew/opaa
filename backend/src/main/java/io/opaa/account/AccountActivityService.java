package io.opaa.account;

import io.opaa.auth.ActiveAccountSql;
import io.opaa.auth.LocalCredentials;
import io.opaa.auth.LocalCredentialsRepository;
import io.opaa.auth.LocalIssuer;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Which accounts may exercise their rights right now: not directory-locked ({@link
 * User#isDirectoryLocked()}) and, for local accounts, {@link LocalCredentials#isLoginCapable}
 * (ADR-0033 Entscheidung 3; no credentials row means inactive). A disabled provider is not part of
 * this. Answers a counting question (ADR-0036, Entscheidung 7); memberships of locked accounts stay
 * in force in {@code GroupMembershipResolver#resolveUserIds}.
 */
@Service
public class AccountActivityService {

  private final UserRepository users;
  private final LocalCredentialsRepository localCredentials;
  private final Clock clock;

  AccountActivityService(
      UserRepository users, LocalCredentialsRepository localCredentials, Clock clock) {
    this.users = users;
    this.localCredentials = localCredentials;
    this.clock = clock;
  }

  /**
   * The moment this definition is evaluated at. A caller that counts the same accounts in SQL
   * ({@link ActiveAccountSql}) passes this instant in, so both halves judge expiry and lockout
   * against the same clock.
   */
  public Instant now() {
    return clock.instant();
  }

  /** Of {@code userIds}, those that may exercise their rights; an empty input answers empty. */
  @Transactional(readOnly = true)
  public Set<UUID> activeAmong(Collection<UUID> userIds) {
    if (userIds.isEmpty()) {
      return Set.of();
    }
    List<User> candidates =
        users.findAllById(userIds).stream().filter(user -> !user.isDirectoryLocked()).toList();
    List<UUID> localIds =
        candidates.stream().filter(AccountActivityService::isLocal).map(User::getId).toList();
    Map<UUID, LocalCredentials> credentialsByUser =
        localIds.isEmpty()
            ? Map.of()
            : localCredentials.findAllById(localIds).stream()
                .collect(Collectors.toMap(LocalCredentials::getUserId, Function.identity()));

    Instant now = clock.instant();
    Set<UUID> active = new HashSet<>();
    for (User candidate : candidates) {
      if (!isLocal(candidate)) {
        active.add(candidate.getId());
        continue;
      }
      LocalCredentials credentials = credentialsByUser.get(candidate.getId());
      if (credentials != null && credentials.isLoginCapable(now)) {
        active.add(candidate.getId());
      }
    }
    return active;
  }

  private static boolean isLocal(User user) {
    return LocalIssuer.URN.equals(user.getIssuer());
  }
}
