package io.opaa.chat;

import io.opaa.instance.RetiredRetentionVariables.Pause;
import io.opaa.space.ChatAutoCleanupPeriods;
import io.opaa.space.ChatAutoCleanupSettings;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Automatic chat cleanup of spaces that switched it on (ADR-0066, Entscheidung 7): archives
 * inactive chats and deletes long-archived ones after the periods read at run start, never counted
 * from before switching on; deletion pauses while {@link ChatAutoCleanupSettings#pauses}. Pinned
 * chats are exempt. Activity is {@code chats.updated_at} alone; the log names only totals.
 */
@Service
public class ChatAutoCleanupService {

  private static final Logger log = LoggerFactory.getLogger(ChatAutoCleanupService.class);

  static final int DELETE_BATCH_SIZE = 200;

  private final ChatRepository chatRepository;
  private final ChatPersonalMarkRepository markRepository;
  private final ChatAutoCleanupSettings settings;
  private final TransactionTemplate transactionTemplate;

  public ChatAutoCleanupService(
      ChatRepository chatRepository,
      ChatPersonalMarkRepository markRepository,
      ChatAutoCleanupSettings settings,
      PlatformTransactionManager transactionManager) {
    this.chatRepository = chatRepository;
    this.markRepository = markRepository;
    this.settings = settings;
    this.transactionTemplate = new TransactionTemplate(transactionManager);
  }

  /**
   * One run at {@code now}: deletes first, then archives, so a chat archived in this run is never
   * deleted in the same one. Each delete batch commits on its own; the caller holds no transaction.
   */
  public void runOnce(Instant now) {
    ChatAutoCleanupSettings.Setting setting = settings.setting();
    ChatAutoCleanupPeriods periods = setting.periods();
    List<Pause> pauses = settings.pauses(setting);
    pauses.forEach(pause -> log.error(pause.error("Chat auto cleanup")));
    int deleted = pauses.isEmpty() ? deleteDue(periods.deleteCutoff(now)) : 0;
    Instant archiveCutoff = periods.archiveCutoff(now);
    Integer archived =
        transactionTemplate.execute(
            status -> {
              int count = markRepository.archiveInactiveForAutoCleanup(archiveCutoff, now);
              markRepository.deleteReturnOnlyRowsBefore(archiveCutoff);
              markRepository.forgetReturnsBefore(archiveCutoff);
              return count;
            });
    if (deleted > 0 || (archived != null && archived > 0)) {
      log.info("Chat auto cleanup: archived {} chat(s), deleted {} chat(s)", archived, deleted);
    }
  }

  private int deleteDue(Instant cutoff) {
    List<UUID> due = chatRepository.findDueForAutoCleanupDeletion(cutoff);
    int deleted = 0;
    for (int from = 0; from < due.size(); from += DELETE_BATCH_SIZE) {
      deleted +=
          deleteBatch(due.subList(from, Math.min(from + DELETE_BATCH_SIZE, due.size())), cutoff);
    }
    return deleted;
  }

  /**
   * Deletes the chats among {@code candidates} that are still due at {@code cutoff}, in one
   * transaction; returns how many. Each candidate is checked again under a lock, so one rescued or
   * switched off since it was found is kept.
   */
  int deleteBatch(List<UUID> candidates, Instant cutoff) {
    Integer count =
        transactionTemplate.execute(
            status -> {
              List<Chat> chats =
                  chatRepository.findAllById(
                      chatRepository.lockStillDueForAutoCleanupDeletion(candidates, cutoff));
              chatRepository.deleteAll(chats);
              return chats.size();
            });
    return count == null ? 0 : count;
  }
}
