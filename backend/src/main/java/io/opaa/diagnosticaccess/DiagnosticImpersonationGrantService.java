package io.opaa.diagnosticaccess;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.api.types.AuditSubjectKind;
import io.opaa.api.types.GroupKind;
import io.opaa.audit.AuditEvent;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.auth.CurrentUser;
import io.opaa.auth.UserRepository;
import io.opaa.common.AccessDeniedException;
import io.opaa.common.NotFoundException;
import io.opaa.common.ValidationException;
import io.opaa.group.GroupRepository;
import io.opaa.permission.GroupMembershipResolver;
import io.opaa.permission.GroupSizeProperties;
import io.opaa.permission.GroupSubject;
import io.opaa.permission.GroupSubjectDirectory;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Grants, revokes and evaluates the "Sicht als" befugnis (ADR-0065, Entscheidung 9c). {@code
 * SYSTEM_ADMIN} may grant it but confers nothing: {@link #requireImpersonationPermission} looks
 * only at grant rows. Unrelated to reading the protocol ({@code SystemRole.AUDITOR}, {@link
 * DiagnosticContextLogQueryService}).
 */
@Service
public class DiagnosticImpersonationGrantService {

  /** The stable {@code code} of the {@code 403} a scope below the Mindestgruppengröße produces. */
  public static final String SCOPE_NO_LONGER_USABLE = "IMPERSONATION_SCOPE_NOT_USABLE";

  private final DiagnosticImpersonationGrantRepository grantRepository;
  private final UserRepository userRepository;
  private final GroupRepository groupRepository;
  private final GroupMembershipResolver membershipResolver;
  private final GroupSubjectDirectory groupDirectory;
  private final GroupSizeProperties groupSizeProperties;
  private final AuditEventRecorder auditEventRecorder;
  private final Clock clock;

  public DiagnosticImpersonationGrantService(
      DiagnosticImpersonationGrantRepository grantRepository,
      UserRepository userRepository,
      GroupRepository groupRepository,
      GroupMembershipResolver membershipResolver,
      GroupSubjectDirectory groupDirectory,
      GroupSizeProperties groupSizeProperties,
      AuditEventRecorder auditEventRecorder,
      Clock clock) {
    this.grantRepository = grantRepository;
    this.userRepository = userRepository;
    this.groupRepository = groupRepository;
    this.membershipResolver = membershipResolver;
    this.groupDirectory = groupDirectory;
    this.groupSizeProperties = groupSizeProperties;
    this.auditEventRecorder = auditEventRecorder;
    this.clock = clock;
  }

  /**
   * Grants the befugnis; {@code SYSTEM_ADMIN} only. Rejects a window that is empty, ends in the
   * past or exceeds {@link DiagnosticImpersonationGrant#MAX_VALIDITY_MONTHS} months. The scope is a
   * provider group ({@link GroupKind#ORG_UNIT} or {@link GroupKind#IDENTITY_PROVIDER}, ADR-0036,
   * Entscheidung 3) checked by {@link #requireUsableScope} here and on every use.
   */
  @Transactional
  public DiagnosticImpersonationGrant grant(
      CurrentUser actor, DiagnosticImpersonationGrantCreation creation) {
    actor.requireSystemAdmin("Nur die Administration darf die Befugnis vergeben");
    Instant now = clock.instant();
    validateWindow(creation, now);

    UUID organizationId = actor.organizationId();
    userRepository
        .findByIdAndOrganizationId(creation.holderUserId(), organizationId)
        .orElseThrow(() -> new NotFoundException("Nutzer nicht gefunden"));
    groupRepository
        .findById(creation.scopeGroupId())
        .filter(group -> organizationId.equals(group.getOrganizationId()))
        .orElseThrow(() -> new NotFoundException("Gruppe nicht gefunden"));
    requireUsableScope(creation.scopeGroupId(), organizationId, ValidationException::new);

    DiagnosticImpersonationGrant saved =
        grantRepository.save(
            new DiagnosticImpersonationGrant(
                organizationId,
                creation.holderUserId(),
                creation.scopeGroupId(),
                creation.validFrom(),
                creation.validUntil(),
                actor.id(),
                now));
    recordGrantEvent(actor, saved, AuditEventType.DIAGNOSTIC_IMPERSONATION_GRANTED);
    return saved;
  }

  /** Revokes an existing grant early. Same restriction as {@link #grant}. */
  @Transactional
  public DiagnosticImpersonationGrant revoke(CurrentUser actor, UUID grantId) {
    actor.requireSystemAdmin("Nur die Administration darf die Befugnis entziehen");
    DiagnosticImpersonationGrant grant =
        grantRepository
            .findByIdAndOrganizationId(grantId, actor.organizationId())
            .orElseThrow(() -> new NotFoundException("Befugnis nicht gefunden"));
    grant.revoke(actor.id(), clock.instant());
    DiagnosticImpersonationGrant saved = grantRepository.save(grant);
    recordGrantEvent(actor, saved, AuditEventType.DIAGNOSTIC_IMPERSONATION_REVOKED);
    return saved;
  }

  /**
   * Revokes what {@code issuerUserId}'s account still confers on others, as part of its deletion
   * (ADR-0016, Entscheidung 4), writing the same event as {@link #revoke}; the rows then go with
   * the cascade. {@code MANDATORY}: runs only in the deleting transaction.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public List<DiagnosticImpersonationGrant> revokeGrantsIssuedBy(
      CurrentUser actor, UUID issuerUserId) {
    actor.requireSystemAdmin("Nur die Administration darf die Befugnis entziehen");
    Instant now = clock.instant();
    List<DiagnosticImpersonationGrant> affected =
        grantRepository.findUnspentIssuedBy(actor.organizationId(), issuerUserId, now);
    for (DiagnosticImpersonationGrant grant : affected) {
      grant.revoke(actor.id(), now);
      grantRepository.save(grant);
      recordGrantEvent(actor, grant, AuditEventType.DIAGNOSTIC_IMPERSONATION_REVOKED);
    }
    return affected;
  }

  /** All grants of the organization, newest first - the administration's own overview. */
  @Transactional(readOnly = true)
  public List<DiagnosticImpersonationGrant> list(CurrentUser actor) {
    actor.requireSystemAdmin("Nur die Administration darf die Befugnisse einsehen");
    return grantRepository.findByOrganizationIdOrderByGrantedAtDesc(actor.organizationId());
  }

  /**
   * The grant that lets {@code actor} assume {@code targetUserId}'s rights context now, or {@link
   * AccessDeniedException}: an unrevoked, valid grant whose scope the target belongs to. The scope
   * is measured again here (ADR-0036, Entscheidung 3); a shrunk scope makes the grant unusable
   * without revoking it.
   */
  @Transactional(readOnly = true)
  public DiagnosticImpersonationGrant requireImpersonationPermission(
      CurrentUser actor, UUID targetUserId) {
    Instant now = clock.instant();
    List<DiagnosticImpersonationGrant> active =
        grantRepository.findActive(actor.organizationId(), actor.id(), now);
    if (active.isEmpty()) {
      throw new AccessDeniedException(
          "Für „Sicht als“ ist eine eigene, befristete Befugnis nötig; Sie halten keine.");
    }
    java.util.Set<UUID> targetGroupIds = membershipResolver.groupIdsForUser(targetUserId);
    List<DiagnosticImpersonationGrant> forThisPerson =
        active.stream()
            .filter(candidate -> targetGroupIds.contains(candidate.getScopeGroupId()))
            .toList();
    if (forThisPerson.isEmpty()) {
      throw new AccessDeniedException(
          "Ihre Befugnis „Sicht als“ gilt nicht für die Organisationseinheit dieser Person.");
    }
    // A holder may legitimately hold several; the usable one decides, not the first one the query
    // happens to return - otherwise an unusable scope would hide a usable one, and the interface's
    // own answer (personContextAvailable) and this path would disagree.
    return forThisPerson.stream()
        .filter(
            candidate -> scopeRefusal(candidate.getScopeGroupId(), actor.organizationId()) == null)
        .findFirst()
        .orElseThrow(
            () ->
                new AccessDeniedException(
                    scopeRefusal(forThisPerson.get(0).getScopeGroupId(), actor.organizationId()),
                    SCOPE_NO_LONGER_USABLE));
  }

  /**
   * Whether {@code actor} holds a valid, unrevoked befugnis with a <b>usable</b> scope right now -
   * what a user interface needs in order to say whether the person context is selectable. The only
   * difference to {@link #requireImpersonationPermission} is the target person: a caller can hold a
   * usable befugnis and still be refused for somebody outside its scope.
   */
  @Transactional(readOnly = true)
  public boolean holdsImpersonationPermission(CurrentUser actor) {
    return impersonationAvailability(actor) == ImpersonationAvailability.USABLE;
  }

  /**
   * The three states an interface has to tell apart: no befugnis at all, one whose scope is
   * currently too small, or a usable one. Without the middle state the interface would say "Sie
   * halten keine" to somebody who holds one.
   */
  @Transactional(readOnly = true)
  public ImpersonationAvailability impersonationAvailability(CurrentUser actor) {
    List<DiagnosticImpersonationGrant> active =
        grantRepository.findActive(actor.organizationId(), actor.id(), clock.instant());
    if (active.isEmpty()) {
      return ImpersonationAvailability.NONE;
    }
    return active.stream()
            .anyMatch(
                grant -> scopeRefusal(grant.getScopeGroupId(), actor.organizationId()) == null)
        ? ImpersonationAvailability.USABLE
        : ImpersonationAvailability.SCOPE_TOO_SMALL;
  }

  /**
   * @see #impersonationAvailability
   */
  public enum ImpersonationAvailability {
    NONE,
    SCOPE_TOO_SMALL,
    USABLE
  }

  /**
   * Whether the scope is usable now: an effective provider group of this organization (not
   * dissolved, provider on, not an unmaintained token group; ADR-0036, Entscheidung 3) reaching at
   * least {@link GroupSizeProperties#minimumGroupSize()} active accounts. Asked at granting and on
   * every use. The refusal never carries the size (ADR-0036, Entscheidung 9).
   */
  private void requireUsableScope(
      UUID scopeGroupId, UUID organizationId, Function<String, RuntimeException> refusal) {
    String reason = scopeRefusal(scopeGroupId, organizationId);
    if (reason != null) {
      throw refusal.apply(reason);
    }
  }

  private String scopeRefusal(UUID scopeGroupId, UUID organizationId) {
    GroupSubject scope = groupDirectory.find(scopeGroupId).orElse(null);
    if (scope == null || !organizationId.equals(scope.organizationId())) {
      return "Der Geltungsbereich ist keine Gruppe dieser Organisation";
    }
    if (scope.internal()) {
      return "Der Geltungsbereich muss eine Anbietergruppe sein - eine interne Gruppe dieses"
          + " Hauses ist keine Organisationseinheit";
    }
    if (scope.dissolved()) {
      return "Der Geltungsbereich ist aufgelöst und kann keine neue Vollmacht mehr tragen";
    }
    if (scope.providerDisabled()) {
      return "Der Identitätsanbieter dieser Gruppe ist abgeschaltet; sie erreicht niemanden";
    }
    if (scope.unmaintained()) {
      return "Diese Token-Gruppe wird von ihrem Anbieter nicht mehr gepflegt; ihre Mitgliedschaft"
          + " ist eingefroren und bildet die Gegenwart nicht mehr ab";
    }
    if (membershipResolver.activeMemberCount(scopeGroupId, organizationId)
        < groupSizeProperties.minimumGroupSize()) {
      return "Der Geltungsbereich ist derzeit eine kleine Gruppe - er liegt unter der"
          + " Mindestgruppengröße, und ein Gruppenkontext dieser Größe gibt eine einzelne Person"
          + " preis";
    }
    return null;
  }

  private void validateWindow(DiagnosticImpersonationGrantCreation creation, Instant now) {
    if (creation.validFrom() == null || creation.validUntil() == null) {
      throw new ValidationException("Die Befugnis braucht einen Beginn und ein Ende");
    }
    if (!creation.validUntil().isAfter(creation.validFrom())) {
      throw new ValidationException("Das Ende der Befugnis muss nach ihrem Beginn liegen");
    }
    if (!creation.validUntil().isAfter(now)) {
      throw new ValidationException("Die Befugnis endet bereits in der Vergangenheit");
    }
    Instant latestAllowed =
        creation
            .validFrom()
            .atZone(ZoneOffset.UTC)
            .plusMonths(DiagnosticImpersonationGrant.MAX_VALIDITY_MONTHS)
            .toInstant();
    if (creation.validUntil().isAfter(latestAllowed)) {
      throw new ValidationException(
          "Die Befugnis darf höchstens "
              + DiagnosticImpersonationGrant.MAX_VALIDITY_MONTHS
              + " Monate gelten");
    }
  }

  /**
   * Object is the holder's pseudonym under {@link AuditObjectType#USER_ACCOUNT}, mirroring how
   * {@code UserService} records a role change - the befugnis is a privilege of an account, and an
   * auditor looks for it there.
   */
  private void recordGrantEvent(
      CurrentUser actor, DiagnosticImpersonationGrant grant, AuditEventType eventType) {
    UUID pseudonym =
        auditEventRecorder.pseudonymFor(grant.getHolderUserId(), grant.getOrganizationId());
    auditEventRecorder.recordUserActionOnSubject(
        AuditEvent.builder()
            .organizationId(grant.getOrganizationId())
            .actor(actor.id())
            .type(eventType)
            .object(AuditObjectType.USER_ACCOUNT, pseudonym, null)
            .subject(AuditSubjectKind.USER, grant.getHolderUserId())
            .after(
                Map.of(
                    "scopeGroupId", grant.getScopeGroupId().toString(),
                    "validFrom", grant.getValidFrom().toString(),
                    "validUntil", grant.getValidUntil().toString(),
                    "revoked", String.valueOf(grant.getRevokedAt() != null)))
            .outcome(AuditOutcome.SUCCESS)
            .build());
  }
}
