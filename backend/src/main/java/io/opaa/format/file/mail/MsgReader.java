package io.opaa.format.file.mail;

import io.opaa.common.Sha256;
import io.opaa.sourceaccess.LoggedName;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.apache.poi.hsmf.MAPIMessage;
import org.apache.poi.hsmf.datatypes.AttachmentChunks;
import org.apache.poi.hsmf.datatypes.ByteChunk;
import org.apache.poi.hsmf.exceptions.ChunkNotFoundException;
import org.apache.poi.poifs.filesystem.DirectoryEntry;
import org.apache.poi.poifs.filesystem.DirectoryNode;
import org.apache.poi.poifs.filesystem.DocumentEntry;
import org.apache.poi.poifs.filesystem.Entry;
import org.jsoup.Jsoup;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Reads Outlook MSG Kopfdaten, body and attachments via POI HSMF, like {@link EmlReader} for EML.
 * {@link MAPIMessage} loads all but attachment data first, bounded by {@link
 * MailProperties#maxMessageBytes()}; attachment data is checked by its declared size before it is
 * read. Oversized attachments and embedded Outlook items are skipped. {@code wantedIndex}
 * materializes one attachment, positions as unfiltered; shared sectors: see {@link StoredBytes}.
 */
final class MsgReader {

  private static final Logger log = LoggerFactory.getLogger(MsgReader.class);

  private MsgReader() {}

  static ParsedMailMessage read(Path file, MailProperties properties) throws IOException {
    return read(file, properties, null, LoggedName.OPEN);
  }

  /**
   * {@code wantedIndex} restricts what is materialized: {@code null} means every attachment, a
   * negative value none at all - see this class' own Javadoc. Log lines name attachments as {@code
   * names} decides.
   */
  static ParsedMailMessage read(
      Path file, MailProperties properties, Integer wantedIndex, LoggedName names)
      throws IOException {
    try (InputStream in = Files.newInputStream(file);
        MAPIMessage message = new MAPIMessage(in)) {
      String subject = safeGet(message::getSubject);
      String from = safeGet(message::getDisplayFrom);
      String to = safeGet(message::getDisplayTo);
      Instant date = safeDate(message);
      String body = extractBody(message);
      List<ParsedMailAttachment> attachments =
          extractAttachments(message, file, properties, wantedIndex, names);
      return new ParsedMailMessage(subject, from, to, date, body, attachments);
    }
  }

  private static String extractBody(MAPIMessage message) {
    String plain = safeGet(message::getTextBody);
    if (plain != null && !plain.isBlank()) {
      return plain;
    }
    String html = safeGet(message::getHtmlBody);
    return html != null ? Jsoup.parse(html).text() : "";
  }

  private static List<ParsedMailAttachment> extractAttachments(
      MAPIMessage message,
      Path file,
      MailProperties properties,
      Integer wantedIndex,
      LoggedName names)
      throws IOException {
    AttachmentChunks[] chunks = message.getAttachmentFiles();
    List<ParsedMailAttachment> attachments = new ArrayList<>(chunks.length);
    AttachmentBudget budget = new AttachmentBudget(properties.maxAttachmentsPerMessage());
    StoredBytes stored = new StoredBytes(Files.size(file));
    // The extraction position an unfiltered run would assign - advanced by every attachment that
    // was read successfully, materialized or not, so a filtered run numbers them identically.
    int position = 0;
    try {
      for (AttachmentChunks chunk : chunks) {
        if (!budget.hasCapacity()) {
          // Not extracted at all - no temp file is ever created for an attachment beyond the
          // configured limit.
          continue;
        }
        budget.reserve();
        boolean materialize = wantedIndex == null || wantedIndex == position;
        ParsedMailAttachment attachment =
            extractAttachment(
                message.getDirectory(), chunk, properties, stored, materialize, names);
        if (attachment == null) {
          continue;
        }
        position++;
        if (attachment.tempFile() != null) {
          attachments.add(attachment);
        }
      }
    } catch (IOException | RuntimeException e) {
      // See EmlReader#read's identical reasoning: whatever this pass already extracted must not
      // leak as an orphaned temp file just because a later attachment failed to read.
      for (ParsedMailAttachment attachment : attachments) {
        deleteQuietly(attachment.tempFile());
      }
      throw e;
    }
    if (budget.exhausted()) {
      log.warn(
          "{} carries more than the configured limit of {} attachments; the remainder was never"
              + " extracted (opaa.indexing.mail.max-attachments-per-message)",
          names.of(file),
          properties.maxAttachmentsPerMessage());
    }
    return attachments;
  }

  /**
   * The attachment behind {@code chunk}, or {@code null} when it could not be read at all (which
   * also skips an extraction position). With {@code materialize} {@code false} the same decisions
   * are made but no temp file is written - the returned record then carries a {@code null} {@link
   * ParsedMailAttachment#tempFile()}, which the caller counts and drops.
   */
  private static ParsedMailAttachment extractAttachment(
      DirectoryNode root,
      AttachmentChunks chunk,
      MailProperties properties,
      StoredBytes stored,
      boolean materialize,
      LoggedName names)
      throws IOException {
    ByteChunk dataChunk;
    String fileName;
    long declaredSize;
    try {
      dataChunk = chunk.getAttachData();
      fileName = resolveFilename(chunk);
      declaredSize = dataChunk != null ? declaredSize(root, chunk) : 0;
    } catch (IOException | RuntimeException e) {
      log.warn("Skipping a mail attachment that could not be read", names.of(e));
      return null;
    }
    if (declaredSize > properties.maxAttachmentBytes()) {
      return skipOversized(fileName, properties, names);
    }
    if (!stored.fits(declaredSize)) {
      return skipBeyondStored(fileName, names);
    }
    byte[] data;
    try {
      data = dataChunk != null ? dataChunk.getValue() : null;
    } catch (RuntimeException e) {
      log.warn("Skipping a mail attachment that could not be read", names.of(e));
      return null;
    }
    if (data == null) {
      // An embedded Outlook item attachment, not a plain file - see this class's own Javadoc.
      log.info("Skipping unsupported (embedded-message) mail attachment chunk");
      return null;
    }
    if (data.length > properties.maxAttachmentBytes()) {
      return skipOversized(fileName, properties, names);
    }
    if (!stored.admit(data)) {
      return skipBeyondStored(fileName, names);
    }
    if (!materialize) {
      return new ParsedMailAttachment(fileName, null);
    }
    Path tempFile = MailAttachmentIo.createTempFile(fileName);
    try (OutputStream out = Files.newOutputStream(tempFile)) {
      out.write(data);
    } catch (IOException e) {
      Files.deleteIfExists(tempFile);
      throw e;
    }
    return new ParsedMailAttachment(fileName, tempFile);
  }

  /**
   * The largest stream size the compound file declares for any stream of the attachment. POI
   * allocates the data buffer in one piece by the declared size, and several entry names can map to
   * the data, so every stream of the attachment is held against the limits before any read.
   */
  private static long declaredSize(DirectoryNode root, AttachmentChunks chunk) throws IOException {
    DirectoryEntry attachment = (DirectoryEntry) root.getEntry(chunk.getPOIFSName());
    long largest = 0;
    for (Entry entry : attachment) {
      if (entry instanceof DocumentEntry document) {
        largest = Math.max(largest, document.getSize());
      }
    }
    return largest;
  }

  private static ParsedMailAttachment skipOversized(
      String fileName, MailProperties properties, LoggedName names) {
    log.warn(
        "Skipping mail attachment {} exceeding the size limit of {} bytes",
        names.of(fileName),
        properties.maxAttachmentBytes());
    return null;
  }

  private static ParsedMailAttachment skipBeyondStored(String fileName, LoggedName names) {
    log.warn(
        "Skipping mail attachment {}: it repeats an earlier attachment or the attachments would"
            + " exceed the message file's own size",
        names.of(fileName));
    return null;
  }

  /**
   * The attachment data one message has handed out so far. POI does not notice entries sharing
   * their sectors, so a repeat of earlier data is refused, and so is data that would take the total
   * past the message file's size, which stores attachments uncompressed.
   */
  private static final class StoredBytes {

    private final Set<String> digests = new HashSet<>();
    private long remaining;

    StoredBytes(long messageBytes) {
      this.remaining = messageBytes;
    }

    /** Whether {@code size} more bytes stay within the message file's size. */
    boolean fits(long size) {
      return size <= remaining;
    }

    boolean admit(byte[] data) {
      if (data.length > remaining || !digests.add(sha256(data))) {
        return false;
      }
      remaining -= data.length;
      return true;
    }

    private static String sha256(byte[] data) {
      return Sha256.hex(data);
    }
  }

  private static String resolveFilename(AttachmentChunks chunk) {
    String longName =
        chunk.getAttachLongFileName() != null ? chunk.getAttachLongFileName().getValue() : null;
    if (longName != null && !longName.isBlank()) {
      return longName;
    }
    String shortName =
        chunk.getAttachFileName() != null ? chunk.getAttachFileName().getValue() : null;
    return shortName != null && !shortName.isBlank() ? shortName : "anhang";
  }

  private static Instant safeDate(MAPIMessage message) {
    try {
      var calendar = message.getMessageDate();
      return calendar != null ? calendar.toInstant() : null;
    } catch (ChunkNotFoundException e) {
      return null;
    }
  }

  @FunctionalInterface
  private interface ChunkSupplier {
    String get() throws ChunkNotFoundException;
  }

  private static String safeGet(ChunkSupplier supplier) {
    try {
      return supplier.get();
    } catch (ChunkNotFoundException e) {
      return null;
    }
  }

  /**
   * Logs rather than throws on a failed delete - called from a {@code catch} block that is already
   * about to rethrow the real failure; a secondary I/O error here must not replace it.
   */
  private static void deleteQuietly(Path file) {
    try {
      Files.deleteIfExists(file);
    } catch (IOException e) {
      log.warn("Failed to delete temp file: {}", file, e);
    }
  }
}
