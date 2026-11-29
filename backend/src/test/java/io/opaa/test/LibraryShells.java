package io.opaa.test;

import io.opaa.asset.AssetShellService;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import java.util.Map;
import java.util.UUID;
import org.springframework.transaction.support.TransactionTemplate;

/** Stores a library as its creation does: the row and its asset shell in one transaction. */
public final class LibraryShells {

  private LibraryShells() {}

  /** Saves {@code library} and registers it as created by {@code creator}; returns the row. */
  public static KnowledgeLibrary saved(
      TransactionTemplate transactions,
      KnowledgeLibraryRepository libraries,
      AssetShellService shells,
      KnowledgeLibrary library,
      UUID creator) {
    return transactions.execute(
        status -> {
          KnowledgeLibrary stored = libraries.save(library);
          shells.registerCreated(
              stored,
              creator,
              Map.of("name", stored.getName(), "sourceType", stored.getSourceType().toString()));
          return stored;
        });
  }
}
