package io.opaa.library;

import io.opaa.common.UnauthorizedException;
import io.opaa.indexing.credentials.SourceConnectionResolver;
import io.opaa.indexing.registry.SourceConnectorRegistry;
import io.opaa.indexing.run.SourceEventIntake;
import io.opaa.indexing.spi.PushIntakeHandler;
import io.opaa.indexing.spi.PushNotification;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import java.util.Objects;
import java.util.UUID;
import java.util.function.UnaryOperator;
import org.springframework.stereotype.Service;

/**
 * Hands a pushed notification to its library's connector push intake (ADR-0038), without a session.
 * Unknown library, no intake and wrong secret all answer the same 401, and every request runs every
 * intake's check once, so neither answer nor timing reveals the library. A connector only queues
 * for the library loaded here.
 */
@Service
public class PushIntakeService {

  private final KnowledgeLibraryRepository libraryRepository;
  private final SourceConnectorRegistry connectors;
  private final SourceConnectionResolver connectionResolver;
  private final SourceEventIntake intake;

  public PushIntakeService(
      KnowledgeLibraryRepository libraryRepository,
      SourceConnectorRegistry connectors,
      SourceConnectionResolver connectionResolver,
      SourceEventIntake intake) {
    this.libraryRepository = libraryRepository;
    this.connectors = connectors;
    this.connectionResolver = connectionResolver;
    this.intake = intake;
  }

  /**
   * @param body the raw request body, already bounded by the caller
   * @param header the request header of the given name, or {@code null}
   * @throws UnauthorizedException for every request that does not authenticate
   */
  public void accept(UUID libraryId, byte[] body, UnaryOperator<String> header) {
    KnowledgeLibrary library = libraryRepository.findById(libraryId).orElse(null);
    PushIntakeHandler own =
        library == null ? null : connectors.pushIntakeHandler(library.getSourceType()).orElse(null);
    for (PushIntakeHandler handler : connectors.pushIntakeHandlers()) {
      if (handler != own) {
        handler.rejectForeign(body, header);
      }
    }
    if (own == null) {
      throw new UnauthorizedException(PushIntakeHandler.UNAUTHORIZED_MESSAGE);
    }
    PushNotification notification =
        Objects.requireNonNull(
            own.acceptNotification(
                library, connectionResolver.effectiveSettings(library), body, header),
            () -> own.getClass().getName() + " returned null");
    intake.enqueue(library, notification);
  }
}
