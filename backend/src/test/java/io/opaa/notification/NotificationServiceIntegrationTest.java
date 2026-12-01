package io.opaa.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.opaa.api.types.NotificationType;
import io.opaa.auth.OidcProviderRepository;
import io.opaa.auth.User;
import io.opaa.auth.UserRepository;
import io.opaa.common.NotFoundException;
import io.opaa.organization.Organization;
import io.opaa.organization.OrganizationRepository;
import io.opaa.test.OpaaIntegrationTest;
import io.opaa.test.ProviderFixtures;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * The postbox actions of the caller: deleting one notification and marking all read touch only the
 * caller's own notifications; someone else's answers like a missing one.
 */
@OpaaIntegrationTest
class NotificationServiceIntegrationTest {

  @Autowired private NotificationService notificationService;
  @Autowired private NotificationRepository notificationRepository;
  @Autowired private UserRepository userRepository;
  @Autowired private OrganizationRepository organizationRepository;
  @Autowired private OidcProviderRepository providerRepository;

  private UUID organizationId;
  private UUID providerId;
  private final List<UUID> createdUserIds = new ArrayList<>();

  @BeforeEach
  void setUp() {
    createdUserIds.clear();
    organizationId =
        organizationRepository
            .save(new Organization(UUID.randomUUID(), "Org Benachrichtigungen"))
            .getId();
    providerId = ProviderFixtures.tokenProvider(providerRepository).getId();
  }

  @AfterEach
  void tearDown() {
    // notifications cascade with their recipient
    userRepository.deleteAllById(createdUserIds);
    organizationRepository.deleteById(organizationId);
    providerRepository.deleteById(providerId);
  }

  @Test
  void deletesOnlyTheCallersOwnNotification() {
    UUID owner = user();
    UUID other = user();
    UUID notification = notify(owner, "Eigene");

    assertThatThrownBy(() -> notificationService.delete(notification, other))
        .isInstanceOf(NotFoundException.class);
    assertThat(notificationRepository.existsById(notification)).isTrue();

    notificationService.delete(notification, owner);

    assertThat(notificationRepository.existsById(notification)).isFalse();
    assertThatThrownBy(() -> notificationService.delete(notification, owner))
        .isInstanceOf(NotFoundException.class);
  }

  @Test
  void marksAllOfTheCallersNotificationsReadAndNoOneElses() {
    UUID owner = user();
    UUID other = user();
    notify(owner, "Erste");
    notify(owner, "Zweite");
    UUID foreign = notify(other, "Fremde");

    notificationService.markAllRead(owner);

    assertThat(notificationRepository.findByRecipientUserIdOrderByCreatedAtDesc(owner))
        .hasSize(2)
        .allSatisfy(n -> assertThat(n.getReadAt()).isNotNull());
    assertThat(notificationRepository.findById(foreign).orElseThrow().getReadAt()).isNull();
  }

  @Test
  void markingAllReadKeepsAnEarlierReadTime() {
    UUID owner = user();
    UUID notification = notify(owner, "Schon gelesen");
    notificationService.markRead(notification, owner);
    var firstRead = notificationRepository.findById(notification).orElseThrow().getReadAt();

    notificationService.markAllRead(owner);

    assertThat(notificationRepository.findById(notification).orElseThrow().getReadAt())
        .isEqualTo(firstRead);
  }

  private UUID notify(UUID recipient, String title) {
    notificationService.notify(
        organizationId, recipient, NotificationType.GROUP_MEMBER_ADDED, null, null, title, null);
    return notificationRepository.findByRecipientUserIdOrderByCreatedAtDesc(recipient).stream()
        .filter(n -> n.getTitle().equals(title))
        .findFirst()
        .orElseThrow()
        .getId();
  }

  private UUID user() {
    User user =
        new User(UUID.randomUUID().toString(), "test-issuer", "user@example.com", "Test User");
    user.setOrganizationId(organizationId);
    UUID id = userRepository.save(user).getId();
    createdUserIds.add(id);
    return id;
  }
}
