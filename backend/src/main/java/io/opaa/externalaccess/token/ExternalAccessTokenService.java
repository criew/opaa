package io.opaa.externalaccess.token;

import io.opaa.account.LocalTokenRevocationService;
import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.asset.AssetCatalogService;
import io.opaa.audit.AuditEvent;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.auth.UserRepository;
import io.opaa.common.AccessDeniedException;
import io.opaa.common.NotFoundException;
import io.opaa.common.ValidationException;
import io.opaa.externalaccess.ExternalAccessSettingsService;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.LibraryAccessService;
import io.opaa.library.ExternalAccessProperties;
import io.opaa.permission.ReadableAssetNames;
import io.opaa.security.LocalAuthKeyService;
import io.opaa.security.LocalAuthKeyService.Purpose;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Issuance, self view and revocation of personal access tokens (ADR-0035, Entscheidung 2). The raw
 * value leaves only once, in {@link IssuedExternalAccessToken}; stored are prefix and HMAC hash
 * ({@link LocalAuthKeyService}). Selectable: readable <em>and</em> released libraries; no edit
 * path. Audit names tokens by id, never name; use is no event. Issuance needs a recent sign-in and
 * is mailed.
 */
@Service
public class ExternalAccessTokenService {

  private final ExternalAccessTokenRepository tokens;
  private final KnowledgeLibraryRepository libraries;
  private final LibraryAccessService libraryAccess;
  private final ExternalAccessLibraryRelease release;
  private final ExternalAccessSettingsService settings;
  private final AssetCatalogService catalog;
  private final LocalAuthKeyService keys;
  private final AuditEventRecorder audit;
  private final UserRepository users;
  private final ExternalAccessTokenMailer mailer;
  private final LocalTokenRevocationService sessions;
  private final ExternalAccessProperties properties;
  private final Clock clock;

  public ExternalAccessTokenService(
      ExternalAccessTokenRepository tokens,
      KnowledgeLibraryRepository libraries,
      LibraryAccessService libraryAccess,
      ExternalAccessLibraryRelease release,
      ExternalAccessSettingsService settings,
      AssetCatalogService catalog,
      LocalAuthKeyService keys,
      AuditEventRecorder audit,
      UserRepository users,
      ExternalAccessTokenMailer mailer,
      LocalTokenRevocationService sessions,
      ExternalAccessProperties properties,
      Clock clock) {
    this.tokens = tokens;
    this.libraries = libraries;
    this.libraryAccess = libraryAccess;
    this.release = release;
    this.settings = settings;
    this.catalog = catalog;
    this.keys = keys;
    this.audit = audit;
    this.users = users;
    this.mailer = mailer;
    this.sessions = sessions;
    this.properties = properties;
    this.clock = clock;
  }

  /**
   * The ceiling an issuance is checked against, from the channel settings - read per call, so a
   * lowered ceiling takes effect on the next issuance without anything being invalidated.
   */
  public Duration maxLifetime() {
    return Duration.ofDays(settings.current().values().tokenMaxLifetimeDays());
  }

  /**
   * Issues a token for {@code ownerId}: libraries readable and released, expiry within {@link
   * #maxLifetime()}. Refused when {@code session}'s sessions ended meanwhile (checked under {@link
   * LocalTokenRevocationService#sessionEndedSince}'s lock) or at {@link
   * ExternalAccessProperties#maxActiveTokensPerAccount} live tokens (counted under an account
   * lock). Returns the stored row with the plain value, which exists nowhere else afterwards.
   */
  @Transactional
  public IssuedExternalAccessToken issue(
      UUID ownerId,
      UUID organizationId,
      String rawName,
      List<UUID> libraryIds,
      Instant expiresAt,
      Jwt session) {
    Objects.requireNonNull(session, "session");
    if (!settings.isEnabled()) {
      throw new AccessDeniedException(
          "Externe KI-Werkzeuge sind für diese Installation ausgeschaltet");
    }
    String name = rawName == null ? "" : rawName.trim();
    if (name.isEmpty()) {
      throw new ValidationException("Ein Zugangstoken braucht einen Namen");
    }
    if (name.length() > 120) {
      throw new ValidationException("Der Name darf höchstens 120 Zeichen lang sein");
    }
    Set<UUID> selected =
        libraryIds == null ? Set.of() : new LinkedHashSet<>(libraryIds.stream().toList());
    if (selected.isEmpty()) {
      throw new ValidationException("Wählen Sie mindestens eine Wissensbibliothek aus");
    }
    Instant now = clock.instant();
    if (expiresAt == null) {
      throw new ValidationException("Ein Zugangstoken braucht ein Ablaufdatum");
    }
    if (!expiresAt.isAfter(now)) {
      throw new ValidationException("Das Ablaufdatum muss in der Zukunft liegen");
    }
    Duration ceiling = maxLifetime();
    if (expiresAt.isAfter(now.plus(ceiling))) {
      throw new ValidationException(
          "Das Ablaufdatum überschreitet die Höchstlaufzeit von " + ceiling.toDays() + " Tagen");
    }
    requireSelectable(ownerId, organizationId, selected);
    if (sessions.sessionEndedSince(ownerId, session)) {
      throw new AccessDeniedException(
          "Ihre Sitzung wurde beendet. Bitte melden Sie sich erneut an.");
    }
    tokens.lockIssuance(ownerId);
    int maxActive = properties.maxActiveTokensPerAccount();
    if (tokens.countActiveOf(ownerId, now) >= maxActive) {
      throw new ValidationException(
          "Sie haben bereits "
              + maxActive
              + " gültige Zugangstokens. Widerrufen Sie eines, bevor Sie ein neues erstellen.");
    }

    String rawValue = ExternalAccessTokenValues.generate();
    ExternalAccessToken saved =
        tokens.save(
            new ExternalAccessToken(
                ownerId,
                name,
                ExternalAccessTokenValues.prefixOf(rawValue),
                keys.lookupHash(Purpose.EXTERNAL_ACCESS_TOKEN_LOOKUP, rawValue),
                now,
                expiresAt,
                selected));
    audit.recordUserAction(
        AuditEvent.builder()
            .organizationId(organizationId)
            .actor(ownerId)
            .type(AuditEventType.API_TOKEN_ISSUED)
            .object(AuditObjectType.API_TOKEN, saved.getId(), null)
            .after(
                Map.of(
                    "libraryIds",
                    selected.stream().map(UUID::toString).sorted().toList(),
                    "expiresAt",
                    expiresAt.toString()))
            .outcome(AuditOutcome.SUCCESS)
            .build());
    users.findById(ownerId).ifPresent(owner -> mailer.sendIssued(owner, name, now));
    return new IssuedExternalAccessToken(saved, rawValue, namesOf(selected));
  }

  /**
   * Exactly the libraries {@link #issue} accepts from {@code ownerId}: readable by that person and
   * released right now, by name. Empty while the channel is closed.
   */
  @Transactional(readOnly = true)
  public List<EligibleLibrary> eligibleLibraries(UUID ownerId, UUID organizationId) {
    if (!settings.isEnabled()) {
      return List.of();
    }
    Set<UUID> readable = libraryAccess.readableLibraryIds(ownerId, organizationId);
    if (readable.isEmpty()) {
      return List.of();
    }
    List<KnowledgeLibrary> released = release.releasedLibrariesAmong(readable);
    Set<UUID> favorites =
        catalog.favoritesAmong(ownerId, released.stream().map(KnowledgeLibrary::getId).toList());
    return released.stream()
        .map(
            library ->
                new EligibleLibrary(
                    library.getId(),
                    library.getName(),
                    library.getDescription(),
                    library.getExternalAccessExpiresAt(),
                    favorites.contains(library.getId())))
        .sorted(Comparator.comparing(EligibleLibrary::name).thenComparing(EligibleLibrary::id))
        .toList();
  }

  /**
   * A library a new token may name, with the end of the release that makes it selectable and the
   * caller's favorite mark the selection filters by.
   */
  public record EligibleLibrary(
      UUID id, String name, String description, Instant releaseExpiresAt, boolean favorite) {}

  /**
   * The caller's own tokens, newest first, each with the names of its selected libraries - a name
   * only while the caller may still read the library, otherwise {@link
   * ReadableAssetNames#UNREADABLE}.
   */
  @Transactional(readOnly = true)
  public List<ExternalAccessTokenView> listOwn(UUID ownerId) {
    List<ExternalAccessToken> own = tokens.findByUserIdOrderByCreatedAtDesc(ownerId);
    Set<UUID> selected = allSelected(own);
    Map<UUID, String> names = new HashMap<>();
    selected.forEach(id -> names.put(id, ReadableAssetNames.UNREADABLE));
    if (!selected.isEmpty()) {
      libraries.findAllById(selected).stream()
          .filter(library -> libraryAccess.canRead(library, ownerId, false))
          .forEach(library -> names.put(library.getId(), library.getName()));
    }
    return own.stream().map(token -> new ExternalAccessTokenView(token, names)).toList();
  }

  /** Revokes one of the caller's own tokens; an unknown or foreign id is not found. */
  @Transactional
  public void revokeOwn(UUID ownerId, UUID organizationId, UUID tokenId) {
    ExternalAccessToken token =
        tokens
            .findByIdAndUserId(tokenId, ownerId)
            .orElseThrow(() -> new NotFoundException("Zugangstoken nicht gefunden"));
    if (token.getRevokedAt() != null) {
      return;
    }
    token.revoke(ExternalAccessTokenRevocationReason.OWNER, clock.instant());
    tokens.save(token);
    audit.recordUserAction(
        AuditEvent.builder()
            .organizationId(organizationId)
            .actor(ownerId)
            .type(AuditEventType.API_TOKEN_REVOKED)
            .object(AuditObjectType.API_TOKEN, token.getId(), null)
            .after(
                Map.of("reason", ExternalAccessTokenRevocationReason.OWNER.name(), "by", "OWNER"))
            .outcome(AuditOutcome.SUCCESS)
            .build());
  }

  /**
   * Records the day of use, at most once per calendar day; never an audit event or counter. Writes
   * only while the token is not revoked, so a concurrent revocation stays.
   */
  public void recordUse(UUID tokenId) {
    tokens.recordUseOn(tokenId, LocalDate.now(clock));
  }

  /** How many live tokens name this library - a number for its owner, never a person. */
  @Transactional(readOnly = true)
  public long countActiveTokensFor(UUID libraryId) {
    return tokens.countActiveContainingLibrary(libraryId, clock.instant());
  }

  private void requireSelectable(UUID ownerId, UUID organizationId, Set<UUID> selected) {
    Set<UUID> readable = libraryAccess.readableLibraryIds(ownerId, organizationId);
    List<UUID> unreadable = selected.stream().filter(id -> !readable.contains(id)).toList();
    if (!unreadable.isEmpty()) {
      // Same wording for "does not exist", "not readable" and "not released": the selection dialog
      // never confirms the existence of a library the person may not see.
      throw new ValidationException(
          "Mindestens eine Bibliothek ist nicht auswählbar - sie ist Ihnen nicht zugänglich oder"
              + " nicht für externe KI-Werkzeuge freigegeben");
    }
    Set<UUID> released = release.releasedAmong(selected);
    if (!released.containsAll(selected)) {
      throw new ValidationException(
          "Mindestens eine Bibliothek ist nicht auswählbar - sie ist Ihnen nicht zugänglich oder"
              + " nicht für externe KI-Werkzeuge freigegeben");
    }
  }

  Set<UUID> allSelected(List<ExternalAccessToken> rows) {
    return rows.stream()
        .flatMap(token -> token.getSelectedLibraryIds().stream())
        .collect(Collectors.toCollection(LinkedHashSet::new));
  }

  Map<UUID, String> namesOf(Set<UUID> libraryIds) {
    if (libraryIds.isEmpty()) {
      return Map.of();
    }
    return libraries.findAllById(libraryIds).stream()
        .collect(Collectors.toMap(KnowledgeLibrary::getId, KnowledgeLibrary::getName));
  }

  /** A token together with the names of the libraries it selected - the shape both lists need. */
  public record ExternalAccessTokenView(ExternalAccessToken token, Map<UUID, String> libraryNames) {

    /** The selection in a stable order, with the name of every library that still exists. */
    public List<SelectedLibrary> libraries() {
      Set<UUID> live = token.getLiveLibraryIds();
      List<SelectedLibrary> result = new ArrayList<>();
      for (UUID libraryId : token.getSelectedLibraryIds()) {
        result.add(
            new SelectedLibrary(
                libraryId, libraryNames.getOrDefault(libraryId, ""), !live.contains(libraryId)));
      }
      result.sort(Comparator.comparing(SelectedLibrary::name).thenComparing(SelectedLibrary::id));
      return result;
    }
  }

  /**
   * One entry of a token's selection, as both lists show it. {@code suspended} marks an entry whose
   * release is gone: it is shown, never dropped, and a later release does not revive it.
   */
  public record SelectedLibrary(UUID id, String name, boolean suspended) {}

  /** A freshly issued token; {@code rawValue} exists here and in the one response, nowhere else. */
  public record IssuedExternalAccessToken(
      ExternalAccessToken token, String rawValue, Map<UUID, String> libraryNames) {

    public ExternalAccessTokenView view() {
      return new ExternalAccessTokenView(token, libraryNames);
    }
  }
}
