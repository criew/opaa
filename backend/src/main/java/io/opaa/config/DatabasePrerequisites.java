package io.opaa.config;

import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Checks for the pgvector extension before migration, whose failure (SQLState 0A000) the migration
 * would only report as "Connection is closed". Missing rights (42501) are left to the migration.
 */
final class DatabasePrerequisites {

  static final String HANDBOOK =
      "See docs/handbuch/betrieb/datenbank.md, section \"Voraussetzungen einer eigenen PostgreSQL\".";

  /** What the server reports about the extension. */
  record Facts(boolean vectorInstalled, boolean vectorAvailable) {}

  private DatabasePrerequisites() {}

  static Facts read(JdbcTemplate jdbc) {
    return new Facts(
        exists(jdbc, "SELECT 1 FROM pg_extension WHERE extname = 'vector'"),
        exists(jdbc, "SELECT 1 FROM pg_available_extensions WHERE name = 'vector'"));
  }

  static Optional<DatabasePrerequisiteException> check(Facts facts) {
    if (facts.vectorInstalled() || facts.vectorAvailable()) {
      return Optional.empty();
    }
    return Optional.of(
        new DatabasePrerequisiteException(
            "The PostgreSQL server has the pgvector extension not installed; the schema migration"
                + " of opaa needs it (CREATE EXTENSION vector).",
            "Install pgvector 0.8.0 or later on the database server - e.g. the image"
                + " pgvector/pgvector or the package postgresql-<version>-pgvector - and start opaa"
                + " again. "
                + HANDBOOK));
  }

  private static boolean exists(JdbcTemplate jdbc, String sql) {
    return !jdbc.queryForList(sql).isEmpty();
  }
}
