package io.opaa.instance;

/**
 * Invalidation bus between the instances (ADR-0053, Entscheidung 5): a change is announced on a
 * Postgres channel and every instance, the sender too, drops the caches bound to the topic. A
 * table-backed cache needs no {@link #publish}, a table trigger announces each change in its
 * transaction; {@link #publish} is for changes that live in no table of their own.
 */
public interface InvalidationBus {

  /**
   * Announces {@code topic} in the current transaction: delivered with its commit, never after a
   * rollback; without a transaction at once. The topic names a cache, never a person or a row.
   */
  void publish(String topic);

  /**
   * Whether this instance currently hears every announcement. While it does not, a bound cache must
   * not answer from memory but read past itself from the database.
   */
  boolean isListening();
}
