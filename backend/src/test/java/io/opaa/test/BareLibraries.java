package io.opaa.test;

import io.opaa.organization.Organization;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * A bare upload library and its owner as rows only, for tests that write chunks through the
 * production path: the chunk writer refuses chunks of a library that does not exist.
 */
public final class BareLibraries {

  private BareLibraries() {}

  /** Inserts library {@code libraryId} with a fresh owner in the default organization. */
  public static void create(JdbcTemplate jdbc, UUID libraryId) {
    create(jdbc, libraryId, false);
  }

  /**
   * {@link #create(JdbcTemplate, UUID)}, as a private library of its owner when {@code ownerOnly}:
   * the mark is fixed at creation.
   */
  public static void create(JdbcTemplate jdbc, UUID libraryId, boolean ownerOnly) {
    UUID owner = ownerOf(libraryId);
    jdbc.update(
        "INSERT INTO users (id, subject, issuer, email, display_name, organization_id)"
            + " VALUES (?, ?, 'test-issuer', ?, 'Bibliothek', ?)",
        owner,
        "bare-" + owner,
        "bare-" + owner + "@example.com",
        Organization.DEFAULT_ID);
    jdbc.update(
        "WITH shell AS (INSERT INTO assets (id, asset_type, organization_id, name, owner_type,"
            + " owner_user_id, owner_only) VALUES (?, 'KNOWLEDGE_LIBRARY', ?, 'Bibliothek', 'USER',"
            + " ?, ?) RETURNING id, organization_id) INSERT INTO knowledge_libraries (id,"
            + " organization_id, source_type) SELECT id, organization_id, 'UPLOAD' FROM shell",
        libraryId,
        Organization.DEFAULT_ID,
        owner,
        ownerOnly);
  }

  /** Inserts upload library {@code libraryId} named {@code name}, owned by {@code owner}. */
  public static void insertUpload(
      JdbcTemplate jdbc, UUID libraryId, UUID organizationId, String name, UUID owner) {
    jdbc.update(
        "WITH shell AS (INSERT INTO assets (id, asset_type, organization_id, name, owner_type,"
            + " owner_user_id) VALUES (?, 'KNOWLEDGE_LIBRARY', ?, ?, 'USER', ?)"
            + " RETURNING id, organization_id) INSERT INTO knowledge_libraries (id,"
            + " organization_id, source_type) SELECT id, organization_id, 'UPLOAD' FROM shell",
        libraryId,
        organizationId,
        name,
        owner);
  }

  /**
   * {@link #insertUpload} plus the owner's explicit OWNER grant: ownership alone grants no read
   * access, only {@code asset_grants} do.
   */
  public static void insertOwnedUpload(
      JdbcTemplate jdbc, UUID libraryId, UUID organizationId, String name, UUID owner) {
    insertUpload(jdbc, libraryId, organizationId, name, owner);
    jdbc.update(
        "INSERT INTO asset_grants (id, asset_type, asset_id, organization_id, subject_type,"
            + " subject_user_id, role, created_at, updated_at) VALUES (?, 'KNOWLEDGE_LIBRARY', ?,"
            + " ?, 'USER', ?, 'OWNER', now(), now())",
        UUID.randomUUID(),
        libraryId,
        organizationId,
        owner);
  }

  /** Removes what {@link #create} inserted; the chunks are the caller's. */
  public static void remove(JdbcTemplate jdbc, UUID libraryId) {
    UUID owner = ownerOf(libraryId);
    jdbc.update("DELETE FROM documents WHERE library_id = ?", libraryId);
    jdbc.update("DELETE FROM assets WHERE id = ?", libraryId);
    jdbc.update("DELETE FROM asset_ownership_history WHERE owner_user_id = ?", owner);
    jdbc.update("DELETE FROM users WHERE id = ?", owner);
  }

  private static UUID ownerOf(UUID libraryId) {
    return UUID.nameUUIDFromBytes(("owner-" + libraryId).getBytes());
  }
}
