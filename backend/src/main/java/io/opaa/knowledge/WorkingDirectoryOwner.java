package io.opaa.knowledge;

import java.util.Objects;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.function.Supplier;

/**
 * Whose working files a store writes under a shared directory (ADR-0053, Entscheidung 8): each
 * instance below its own subdirectory; a sweep removes only those of dead instances.
 */
public record WorkingDirectoryOwner(Supplier<UUID> instance, Predicate<UUID> alive) {

  public WorkingDirectoryOwner {
    Objects.requireNonNull(instance, "instance");
    Objects.requireNonNull(alive, "alive");
  }

  /** A store used on its own: one identity of its own, every other one counts as dead. */
  public static WorkingDirectoryOwner standalone() {
    UUID own = UUID.randomUUID();
    return new WorkingDirectoryOwner(() -> own, own::equals);
  }
}
