package io.opaa.searchadmin;

/**
 * One search path's state. {@link SearchPathCondition#INCOMPLETE} and {@link
 * SearchPathCondition#OUTDATED} are decided by the same per-library counts the page shows
 * (ADR-0065).
 *
 * @param libraryCount libraries holding at least one chunk at all.
 */
public record SearchPathStatus(
    SearchPathName path,
    SearchPathCondition condition,
    long affectedLibraryCount,
    long libraryCount) {

  public enum SearchPathName {
    VECTOR,
    FULL_TEXT
  }

  public enum SearchPathCondition {
    ACTIVE,
    DISABLED,
    INCOMPLETE,
    OUTDATED,
    /** Vector path only: the index was built with another embedding model. */
    SUSPENDED
  }
}
