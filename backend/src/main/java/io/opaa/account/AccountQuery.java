package io.opaa.account;

import io.opaa.api.types.LocalAccountState;
import io.opaa.api.types.ProviderType;
import io.opaa.api.types.SystemRole;
import java.util.UUID;

/**
 * Filter, sort and page of the account list of the administration. The bounds are those of {@link
 * LocalUserQuery}. {@code status}, {@code withoutExpiry} and {@code inactive} describe local
 * accounts only and therefore narrow the list to them ({@link #localOnly()}); {@code withoutExpiry}
 * and {@code inactive} mean the same set here as on the local list, {@code withoutExpiry} also the
 * set behind the standing notice's count.
 */
public record AccountQuery(
    String query,
    ProviderType providerType,
    UUID providerId,
    SystemRole role,
    LocalAccountState status,
    boolean withoutExpiry,
    boolean inactive,
    Sort sort,
    boolean descending,
    int page,
    int size) {

  public static final int MAX_PAGE_SIZE = LocalUserQuery.MAX_PAGE_SIZE;
  public static final int DEFAULT_PAGE_SIZE = LocalUserQuery.DEFAULT_PAGE_SIZE;
  public static final int MAX_PAGE = LocalUserQuery.MAX_PAGE;
  public static final int MAX_QUERY_LENGTH = LocalUserQuery.MAX_QUERY_LENGTH;

  /**
   * The sort fields of the account list. The four of {@link LocalUserQuery.Sort} plus the three
   * columns the list gained with the provider accounts. The activity class is deliberately not
   * among them and never will be (ADR-0033, Entscheidung 11): a list sortable by "last used" is the
   * evaluation path that decision rules out. The three added ones carry no such risk - origin, role
   * and state say where an account comes from and whether it can sign in, not when someone worked.
   */
  public enum Sort {
    DISPLAY_NAME,
    EMAIL,
    EXPIRES_AT,
    CREATED_AT,
    /** Local accounts first, then the providers by name; an unknown issuer last. */
    ORIGIN,
    /** By privilege: Nutzer, Revision, Systemverwaltung - the order the labels read in. */
    ROLE,
    /** By what needs attention: gesperrt, abgelaufen, eingeladen, aktiv; provider accounts last. */
    STATUS
  }

  public AccountQuery {
    LocalUserQuery.requirePage(page, size);
    if (sort == null) {
      sort = Sort.DISPLAY_NAME;
    }
    query = LocalUserQuery.normalizedQuery(query);
  }

  /** Whether one of the filters that only a local account can satisfy is set. */
  public boolean localOnly() {
    return status != null || withoutExpiry || inactive;
  }
}
