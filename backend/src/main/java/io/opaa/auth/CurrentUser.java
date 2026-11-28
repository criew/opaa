package io.opaa.auth;

import io.opaa.api.types.SystemRole;
import io.opaa.common.AccessDeniedException;
import java.util.Objects;
import java.util.UUID;

/**
 * Snapshot of the caller's identity, populated once by {@link UserProvisioningFilter}; not the
 * {@link User} entity (load that via {@link UserService} when needed). Not a record and without
 * usable constructor: if the resolver chain were misconfigured, Spring's data binding could
 * otherwise construct an attacker-chosen identity from request parameters. The private no-arg
 * constructor always throws, defeating {@code BeanUtils.getResolvableConstructor}; tests use {@link
 * #of}.
 */
public final class CurrentUser {

  private final UUID id;
  private final UUID organizationId;
  private final SystemRole systemRole;
  private final String displayName;
  private final String email;
  private final UUID accessTokenId;

  /**
   * Reflection guard, never called by application code - see the class Javadoc. Spring's data
   * binder resolves and invokes exactly this constructor for any attempted command-object binding,
   * and it always fails that attempt.
   */
  private CurrentUser() {
    throw new UnsupportedOperationException(
        "CurrentUser must never be constructed via reflection/data binding");
  }

  private CurrentUser(
      UUID id,
      UUID organizationId,
      SystemRole systemRole,
      String displayName,
      String email,
      UUID accessTokenId) {
    this.id = id;
    this.organizationId = organizationId;
    this.systemRole = systemRole;
    this.displayName = displayName;
    this.email = email;
    this.accessTokenId = accessTokenId;
  }

  public UUID id() {
    return id;
  }

  public UUID organizationId() {
    return organizationId;
  }

  public SystemRole systemRole() {
    return systemRole;
  }

  public String displayName() {
    return displayName;
  }

  /** The address the identity provider asserted at this sign-in; may be {@code null}. */
  public String email() {
    return email;
  }

  /**
   * The access token this call arrived on, or {@code null} for a signed-in person. Carried by the
   * caller itself rather than by the request or the thread, so the effective view and the quota key
   * of a token call travel wherever the caller goes. Only {@link #forExternalAccess} sets it, and
   * never to {@code null}.
   */
  public UUID accessTokenId() {
    return accessTokenId;
  }

  public boolean isSystemAdmin() {
    return systemRole == SystemRole.SYSTEM_ADMIN;
  }

  /**
   * Refuses every caller but the system administration with {@code message} as the user-facing text
   * of the 403.
   */
  public void requireSystemAdmin(String message) {
    if (!isSystemAdmin()) {
      throw new AccessDeniedException(message);
    }
  }

  /**
   * The caller of an external-access token call (ADR-0035): the person's identity, never their
   * system role, so authorisation out of this snapshot cannot widen {@code
   * ExternalAccessPathAllowlist}. The token id is mandatory, so a token call is never mistaken for
   * a signed-in person.
   */
  static CurrentUser forExternalAccess(User user, UUID accessTokenId) {
    Objects.requireNonNull(accessTokenId, "An access-token caller needs the id of its token");
    return new CurrentUser(
        user.getId(),
        user.getOrganizationId(),
        SystemRole.USER,
        user.getDisplayName(),
        user.getEmail(),
        accessTokenId);
  }

  /**
   * The caller of a token call of a service account (ADR-0035, Entscheidung 7): the account's id
   * and organization under the lowest system role, its name as display name and no address. It is
   * no person - the id resolves to no {@link User}, and nothing reachable with an access token
   * needs one.
   */
  static CurrentUser forServiceAccount(
      UUID serviceAccountId, UUID organizationId, String name, UUID accessTokenId) {
    Objects.requireNonNull(accessTokenId, "An access-token caller needs the id of its token");
    return new CurrentUser(
        Objects.requireNonNull(serviceAccountId, "serviceAccountId"),
        Objects.requireNonNull(organizationId, "organizationId"),
        SystemRole.USER,
        name,
        null,
        accessTokenId);
  }

  static CurrentUser from(User user) {
    return new CurrentUser(
        user.getId(),
        user.getOrganizationId(),
        user.getSystemRole(),
        user.getDisplayName(),
        user.getEmail(),
        null);
  }

  /**
   * Test-only construction path for code outside {@code io.opaa.auth} - never used by Spring MVC.
   */
  public static CurrentUser of(
      UUID id, UUID organizationId, SystemRole systemRole, String displayName) {
    return new CurrentUser(id, organizationId, systemRole, displayName, null, null);
  }

  public static CurrentUser of(
      UUID id, UUID organizationId, SystemRole systemRole, String displayName, String email) {
    return new CurrentUser(id, organizationId, systemRole, displayName, email, null);
  }

  @Override
  public boolean equals(Object other) {
    if (this == other) {
      return true;
    }
    if (!(other instanceof CurrentUser that)) {
      return false;
    }
    return Objects.equals(id, that.id)
        && Objects.equals(organizationId, that.organizationId)
        && systemRole == that.systemRole
        && Objects.equals(displayName, that.displayName)
        && Objects.equals(email, that.email)
        && Objects.equals(accessTokenId, that.accessTokenId);
  }

  @Override
  public int hashCode() {
    return Objects.hash(id, organizationId, systemRole, displayName, email, accessTokenId);
  }

  @Override
  public String toString() {
    return "CurrentUser[id="
        + id
        + ", organizationId="
        + organizationId
        + ", systemRole="
        + systemRole
        + ", displayName="
        + displayName
        + ", email="
        + email
        + ", accessToken="
        + (accessTokenId != null)
        + "]";
  }
}
