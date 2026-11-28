package io.opaa.indexing.spi;

import io.opaa.knowledge.KnowledgeLibrary;
import java.util.function.UnaryOperator;

/**
 * Optional ability of a {@link SourceConnector} whose descriptor names a {@link PushIntake}: takes
 * one notification the source pushes to the library's endpoint. The endpoint is reachable without a
 * session, so the handler authenticates the request against the library's push secret itself.
 */
public interface PushIntakeHandler {

  /** The one German 401 every refused notification gets, whatever the reason. */
  String UNAUTHORIZED_MESSAGE = "Benachrichtigung nicht autorisiert";

  /**
   * Authenticates and parses one notification for {@code library}; returns what to look at ({@link
   * PushNotification#none()}, never {@code null}). Queueing is the core's.
   *
   * @param settings the connector settings stored on {@code library}, {@code null} for none
   * @throws io.opaa.common.UnauthorizedException (401) without proof of the library's secret
   */
  PushNotification acceptNotification(
      KnowledgeLibrary library, ConnectorData settings, byte[] body, UnaryOperator<String> header);

  /**
   * Does the work of refusing a notification for a library without this handler's secret - the same
   * checks against a stand-in, result discarded - so the answer time of the shared intake does not
   * tell whether a library exists or which connector it has.
   */
  void rejectForeign(byte[] body, UnaryOperator<String> header);
}
