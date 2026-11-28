package io.opaa.library;

import java.util.UUID;

/**
 * How many personal access tokens carry a library in their selection (ADR-0035): a number, no
 * names, persons or usage. A seam so the dependency on {@code io.opaa.externalaccess.token} stays
 * one-way.
 */
public interface LibraryExternalAccessTokenCounter {

  /**
   * Tokens that are neither revoked nor expired and whose selection entry for {@code libraryId} has
   * not been extinguished - that is, exactly those the library currently acts in.
   */
  long countActiveTokensFor(UUID libraryId);
}
