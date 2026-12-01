package io.opaa.auth;

import io.opaa.api.types.Tip;
import java.sql.Array;
import java.sql.SQLException;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * The per-account state of the context tips ({@code users.tips_off}, {@code users.tips_seen}):
 * whether the person wants tips and which ones were seen, as plain values without point in time,
 * counter or order. Like {@link QuickTourHint}, {@link User} does not map the columns, so no entity
 * write ever resets them; only the erasure of the personal reference clears them. Writing them
 * changes no other column and writes no audit entry, no metric and no log line about the person.
 */
@Service
public class Tips {

  /** The state of an account; an unknown account wants tips and has seen none. */
  public record State(boolean enabled, Set<Tip> seen) {}

  private final JdbcTemplate jdbc;

  public Tips(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  /** The state of {@code accountId}; a stored value this release does not know is left out. */
  public State stateOf(UUID accountId) {
    List<State> rows =
        jdbc.query(
            "SELECT tips_off, tips_seen FROM users WHERE id = ?",
            (rs, i) ->
                new State(!Boolean.TRUE.equals(rs.getObject("tips_off")), seen(rs.getArray(2))),
            accountId);
    return rows.isEmpty() ? new State(true, EnumSet.noneOf(Tip.class)) : rows.getFirst();
  }

  /** Switches the tips of {@code accountId} on or off; the seen tips stay. */
  public void setEnabled(UUID accountId, boolean enabled) {
    jdbc.update(
        "UPDATE users SET tips_off = ? WHERE id = ? AND tips_off IS DISTINCT FROM ?",
        !enabled,
        accountId,
        !enabled);
  }

  /** Marks {@code tip} seen for {@code accountId}; idempotent, a second call writes nothing. */
  public void markSeen(UUID accountId, Tip tip) {
    jdbc.update(
        "UPDATE users SET tips_seen = array_append(coalesce(tips_seen, '{}'), ?)"
            + " WHERE id = ? AND NOT (? = ANY (coalesce(tips_seen, '{}')))",
        tip.name(),
        accountId,
        tip.name());
  }

  /** Forgets every seen tip of {@code accountId}; the switch stays. */
  public void resetSeen(UUID accountId) {
    jdbc.update(
        "UPDATE users SET tips_seen = NULL WHERE id = ? AND tips_seen IS NOT NULL", accountId);
  }

  private static Set<Tip> seen(Array array) throws SQLException {
    Set<Tip> seen = EnumSet.noneOf(Tip.class);
    if (array == null) {
      return seen;
    }
    for (Object stored : (Object[]) array.getArray()) {
      for (Tip tip : Tip.values()) {
        if (tip.name().equals(stored)) {
          seen.add(tip);
        }
      }
    }
    return seen;
  }
}
