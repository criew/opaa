package io.opaa.notification;

import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.NotificationType;
import io.opaa.common.NotFoundException;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates and serves minimal in-app notifications - see {@link Notification}'s Javadoc for why this
 * stays deliberately narrow.
 */
@Service
@Transactional(readOnly = true)
public class NotificationService {

  private final NotificationRepository notificationRepository;
  private final Clock clock;

  public NotificationService(NotificationRepository notificationRepository, Clock clock) {
    this.notificationRepository = notificationRepository;
    this.clock = clock;
  }

  @Transactional
  public void notify(
      UUID organizationId,
      UUID recipientUserId,
      NotificationType type,
      AuditObjectType objectType,
      UUID objectId,
      String title,
      String body) {
    notificationRepository.save(
        new Notification(organizationId, recipientUserId, type, objectType, objectId, title, body));
  }

  /** The recipient's newest notifications, newest first, capped at {@code limit}. */
  public List<Notification> listForRecipient(UUID currentUserId, int limit) {
    return notificationRepository.findByRecipientUserIdOrderByCreatedAtDesc(
        currentUserId, PageRequest.of(0, limit));
  }

  /**
   * Deletes the notifications of {@code type} created before {@code cutoff} and returns how many -
   * for a type that carries its own retention period (today only the external-access mass-retrieval
   * alert). Everything else is kept until its recipient deletes it or it goes with account or
   * object.
   */
  @Transactional
  public int deleteOlderThan(NotificationType type, Instant cutoff) {
    return notificationRepository.deleteByTypeAndCreatedAtBefore(type, cutoff);
  }

  /**
   * Deletes every notification about {@code objectId}, read or not, in the caller's transaction -
   * for an object erased with everything that names it.
   */
  @Transactional
  public int deleteAbout(UUID objectId) {
    return notificationRepository.deleteByObjectId(objectId);
  }

  /** How many notifications about {@code objectId} remain. */
  @Transactional(readOnly = true)
  public long countAbout(UUID objectId) {
    return notificationRepository.countByObjectId(objectId);
  }

  @Transactional
  public void markRead(UUID notificationId, UUID currentUserId) {
    Notification notification = ownedBy(notificationId, currentUserId);
    notification.markRead();
    notificationRepository.save(notification);
  }

  /** Marks every unread notification of the caller read; a no-op when none is unread. */
  @Transactional
  public void markAllRead(UUID currentUserId) {
    notificationRepository.markAllRead(currentUserId, Instant.now(clock));
  }

  /**
   * Deletes one of the caller's own notifications, read or not. Someone else's notification answers
   * like a missing one, so its existence stays hidden.
   */
  @Transactional
  public void delete(UUID notificationId, UUID currentUserId) {
    notificationRepository.delete(ownedBy(notificationId, currentUserId));
  }

  private Notification ownedBy(UUID notificationId, UUID currentUserId) {
    return notificationRepository
        .findById(notificationId)
        .filter(n -> n.getRecipientUserId().equals(currentUserId))
        .orElseThrow(() -> new NotFoundException("Benachrichtigung nicht gefunden"));
  }
}
