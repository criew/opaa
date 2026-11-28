package io.opaa.common;

import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.IdentityHashMap;
import java.util.Set;
import org.hibernate.TransactionException;
import org.springframework.transaction.TransactionSystemException;

/**
 * Whether a failure means the database connection is gone, not that the statement was wrong:
 * SQLState class {@code 08}, {@code 57P01} to {@code 57P03}, a pool timeout, or a failed
 * rollback/commit without SQLState. Reads the whole cause chain, including suppressed, {@link
 * SQLException#getNextException() next} exceptions and what a failed rollback hides, through Spring
 * and Hibernate wrappers. Constraint, parser, model or validation failures never qualify.
 */
public final class DatabaseConnectionLoss {

  /** {@code admin_shutdown}, {@code crash_shutdown}, {@code cannot_connect_now}. */
  private static final Set<String> SESSION_ENDED = Set.of("57P01", "57P02", "57P03");

  private static final String CONNECTION_EXCEPTION_CLASS = "08";

  private DatabaseConnectionLoss() {}

  public static boolean isConnectionLoss(Throwable failure) {
    Set<Throwable> seen = Collections.newSetFromMap(new IdentityHashMap<>());
    Deque<Throwable> pending = new ArrayDeque<>();
    if (failure != null) {
      pending.push(failure);
    }
    while (!pending.isEmpty()) {
      Throwable current = pending.pop();
      if (!seen.add(current)) {
        continue;
      }
      if (endsTheConnection(current)) {
        return true;
      }
      related(current, pending);
    }
    return false;
  }

  private static boolean endsTheConnection(Throwable failure) {
    if (failure instanceof SQLTransientConnectionException) {
      return true;
    }
    if (endsATransaction(failure)
        && failure.getCause() instanceof SQLException cause
        && cause.getSQLState() == null) {
      return true;
    }
    if (!(failure instanceof SQLException sql) || sql.getSQLState() == null) {
      return false;
    }
    String state = sql.getSQLState();
    return state.startsWith(CONNECTION_EXCEPTION_CLASS) || SESSION_ENDED.contains(state);
  }

  private static boolean endsATransaction(Throwable failure) {
    return failure instanceof TransactionSystemException || failure instanceof TransactionException;
  }

  private static void related(Throwable failure, Deque<Throwable> pending) {
    if (failure.getCause() != null) {
      pending.push(failure.getCause());
    }
    for (Throwable suppressed : failure.getSuppressed()) {
      pending.push(suppressed);
    }
    if (failure instanceof SQLException sql && sql.getNextException() != null) {
      pending.push(sql.getNextException());
    }
    if (failure instanceof TransactionSystemException rollback
        && rollback.getApplicationException() != null) {
      pending.push(rollback.getApplicationException());
    }
  }
}
