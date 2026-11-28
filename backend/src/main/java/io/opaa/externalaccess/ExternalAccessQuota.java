package io.opaa.externalaccess;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.opaa.common.TooManyRequestsException;
import io.opaa.instance.InstanceRegistry;
import io.opaa.search.AccessTokenQuota;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Optional;
import java.util.UUID;
import java.util.function.IntSupplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Quota of one access token (ADR-0035): sliding hour windows per token and per person, sized per
 * call from the settings, in place of the per-address limit. A load brake; never persisted,
 * evaluated per person or displayed, and a refusal writes no entry. Process-local (ADR-0053,
 * Entscheidung 12): each instance grants the setting divided by the live instances, rounded up,
 * recounted at most every {@link #LIVE_COUNT_REFRESH}.
 */
@Component
public class ExternalAccessQuota implements AccessTokenQuota {

  private static final Duration WINDOW = Duration.ofHours(1);

  /** Upper bound on tracked tokens; beyond it the least valuable window is forgotten. */
  private static final long MAX_TRACKED_TOKENS = 50_000;

  /** How long the number of live instances is reused before it is read again. */
  static final Duration LIVE_COUNT_REFRESH = Duration.ofSeconds(30);

  private final ExternalAccessSettingsService settings;
  private final Clock clock;
  private final IntSupplier liveInstances;
  private final ServiceAccountTokens serviceAccounts;
  private final PersonalTokenOwners owners;
  private final Cache<UUID, Deque<Long>> windows;
  private final Cache<UUID, Deque<Long>> ownerWindows;
  private volatile LiveCount liveCount;

  /** A number of live instances and when it was read, by this process's clock. */
  private record LiveCount(int instances, long readAtMillis) {}

  @Autowired
  public ExternalAccessQuota(
      ExternalAccessSettingsService settings,
      Clock clock,
      InstanceRegistry registry,
      ServiceAccountTokens serviceAccounts,
      PersonalTokenOwners owners) {
    this(settings, clock, registry::liveCount, serviceAccounts, owners);
  }

  ExternalAccessQuota(
      ExternalAccessSettingsService settings, Clock clock, IntSupplier liveInstances) {
    this(settings, clock, liveInstances, tokenId -> Optional.empty());
  }

  ExternalAccessQuota(
      ExternalAccessSettingsService settings,
      Clock clock,
      IntSupplier liveInstances,
      ServiceAccountTokens serviceAccounts) {
    this(settings, clock, liveInstances, serviceAccounts, tokenId -> Optional.empty());
  }

  ExternalAccessQuota(
      ExternalAccessSettingsService settings,
      Clock clock,
      IntSupplier liveInstances,
      ServiceAccountTokens serviceAccounts,
      PersonalTokenOwners owners) {
    this.settings = settings;
    this.clock = clock;
    this.liveInstances = liveInstances;
    this.serviceAccounts = serviceAccounts;
    this.owners = owners;
    this.windows = newWindows();
    this.ownerWindows = newWindows();
  }

  private static Cache<UUID, Deque<Long>> newWindows() {
    return Caffeine.newBuilder()
        // Twice the window, so timestamps still inside it survive an idle stretch.
        .expireAfterAccess(WINDOW.multipliedBy(2))
        .maximumSize(MAX_TRACKED_TOKENS)
        .build();
  }

  /**
   * Counts one request of {@code accessTokenId}; throws {@link TooManyRequestsException} once the
   * window is full. A {@code null} token (signed-in person) passes. A service-account token counts
   * in its account's window; a personal token in its own and in its person's, so more tokens buy no
   * requests.
   */
  @Override
  public void requireWithinQuota(UUID accessTokenId) {
    if (accessTokenId == null) {
      return;
    }
    long now = clock.millis();
    Optional<ServiceAccountTokens.ServiceAccountOfToken> account =
        serviceAccounts.serviceAccountOf(accessTokenId);
    UUID windowKey =
        account.map(ServiceAccountTokens.ServiceAccountOfToken::id).orElse(accessTokenId);
    int configured =
        account
            .map(ServiceAccountTokens.ServiceAccountOfToken::rateLimitPerHour)
            .orElseGet(() -> settings.current().values().tokenRateLimitPerHour());
    int limit = shareOf(configured, now);
    Deque<Long> window = windows.get(windowKey, key -> new ArrayDeque<>());
    take(window, limit, now);
    if (account.isPresent()) {
      return;
    }
    Optional<UUID> owner = owners.ownerOf(accessTokenId);
    if (owner.isEmpty()) {
      return;
    }
    try {
      take(ownerWindows.get(owner.get(), key -> new ArrayDeque<>()), limit, now);
    } catch (TooManyRequestsException refused) {
      synchronized (window) {
        window.removeLastOccurrence(now);
      }
      throw refused;
    }
  }

  /** Counts {@code now} in {@code window}, or refuses once it holds {@code limit} requests. */
  private static void take(Deque<Long> window, int limit, long now) {
    synchronized (window) {
      long cutoff = now - WINDOW.toMillis();
      while (!window.isEmpty() && window.peekFirst() < cutoff) {
        window.pollFirst();
      }
      if (window.size() >= limit) {
        long waitMillis = window.peekFirst() + WINDOW.toMillis() - now;
        throw new TooManyRequestsException(
            "Das Kontingent dieses Zugangs ist erschöpft — bitte versuchen Sie es später erneut.",
            Math.max(1, (waitMillis + 999) / 1000));
      }
      window.addLast(now);
    }
  }

  /** This instance's share of the installation's quota {@code limit}, at least one request. */
  private int shareOf(int limit, long now) {
    LiveCount current = liveCount;
    if (current == null
        || now < current.readAtMillis()
        || now - current.readAtMillis() >= LIVE_COUNT_REFRESH.toMillis()) {
      current = new LiveCount(Math.max(1, liveInstances.getAsInt()), now);
      liveCount = current;
    }
    return Math.max(1, (limit + current.instances() - 1) / current.instances());
  }

  /** Forgets every window - for a test, and for nothing else. */
  void reset() {
    windows.invalidateAll();
    ownerWindows.invalidateAll();
  }
}
