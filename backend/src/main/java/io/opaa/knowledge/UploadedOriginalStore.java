package io.opaa.knowledge;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Function;

/**
 * Storage of uploaded originals (ADR-0030); the backend is known to the adapter alone. Every read
 * and delete checks organization <em>and</em> library, follows links first and requires existence,
 * with failures indistinguishable (one 404). An attachment's synthetic locator resolves to "not
 * there", so {@link #delete} treats it as nothing to remove (ADR-0022).
 */
public interface UploadedOriginalStore {

  /**
   * The storage area of chat attachments ({@code io.opaa.chat.ChatAttachmentService}) inside each
   * organization's storage: no library row names it, so the orphan cleanup of libraries never lists
   * or removes it; the chat attachments' own cleanup holds its originals against their rows.
   */
  UUID CHAT_ATTACHMENT_AREA =
      UUID.nameUUIDFromBytes("opaa-chat-attachments".getBytes(StandardCharsets.UTF_8));

  /**
   * Takes {@code bytes} for a new original of {@code libraryId}, which belongs to {@code
   * organizationId}, under a freshly allocated name ending in {@code extension} and returns the
   * local working file they were written to. The caller closes the stream. Nothing is left behind
   * when accepting fails.
   */
  AcceptedUpload accept(UUID organizationId, UUID libraryId, String extension, InputStream bytes)
      throws IOException;

  /**
   * The original behind {@code ref} as servable content, or empty when it does not resolve - both
   * answer the caller's "no original available" alike. {@code declaredContentType} is the row's own
   * type; the store only fills in a type where it is missing.
   */
  Optional<DocumentContent> openForDownload(
      UploadedOriginalRef ref, String fileName, String declaredContentType);

  /**
   * Runs {@code action} on a local file holding the original's bytes, or returns empty without
   * running it when {@code ref} does not resolve. The file is only valid for the duration of the
   * call, and a copy the store had to make for it is removed on every exit - including one where
   * {@code action} ends in an exception, which reaches the caller unchanged. {@code action} must
   * not return {@code null}.
   */
  <T> Optional<T> withLocalFile(UploadedOriginalRef ref, Function<Path, T> action);

  /**
   * Removes the original behind {@code ref}, together with every older version the storage keeps of
   * it; one that does not resolve is left alone.
   */
  void delete(UploadedOriginalRef ref);

  /**
   * Whether {@code ref} resolves to an original this store holds for {@code ref}'s library inside
   * {@code ref}'s organization. A locator whose organization segment names another organization is
   * not this library's, however well the library segment matches.
   */
  boolean belongsToLibrary(UploadedOriginalRef ref);

  /**
   * Visits the originals this store wrote on {@code libraryId}'s own level, page by page; anything
   * deeper or unresolvable is never visited, so never offered for deletion. Each is reported under
   * the locator {@link AcceptedUpload#store()} would return.
   *
   * @throws UploadStoreUnavailableException when the store cannot be listed right now
   */
  void forEachStoredOriginal(UUID organizationId, UUID libraryId, Consumer<StoredOriginal> visitor);

  /**
   * Visits the library ids with a storage area directly below {@code organizationId}, matched by
   * segment; non-library entries and an area leading to another area of the same storage are
   * skipped, so no original is offered for deletion twice.
   *
   * @throws UploadStoreUnavailableException when the store cannot be listed right now
   */
  void forEachStoredLibrary(UUID organizationId, Consumer<UUID> visitor);

  /**
   * How many non-current copies (old versions, delete markers) the storage keeps on {@code
   * libraryId}'s level. A store that cannot tell must throw, never answer none.
   *
   * @throws UploadStoreUnavailableException when this cannot be determined right now
   */
  long countRetainedVersions(UUID organizationId, UUID libraryId);

  /**
   * Removes what {@link #countRetainedVersions} counts and returns how many it removed; the current
   * originals stay.
   *
   * @throws UploadStoreUnavailableException when the retained versions cannot be listed right now
   */
  int eraseRetainedVersions(UUID organizationId, UUID libraryId);

  /**
   * One original as the listing sees it.
   *
   * @param locator the value {@code documents.file_path} carries for this original
   * @param lastModified as recorded; without it the listing moment, so an unknown age is never too
   *     old
   */
  record StoredOriginal(String locator, Instant lastModified, long size) {}

  /**
   * Runs once at startup ({@code UploadPendingRecoveryRunner}) beside working instances: touches
   * only what dead instances left (working files, local copies) and reports an unreachable store
   * without failing the start (ADR-0030, Entscheidung 7 und 9; ADR-0053, Entscheidung 8).
   */
  default void recoverAfterRestart() {}

  /**
   * Bytes taken for an upload with the local working file the rest of it runs on (the filesystem
   * adapter's is the original). Accepting and storing are two steps (ADR-0030, Entscheidung 2) and
   * must not collapse, since checks between them still reject. {@link #release()} keeps the
   * original, {@link #discard()} removes both.
   */
  interface AcceptedUpload {

    /** The local file this upload's processing reads, valid until it is released or discarded. */
    Path workingFile();

    /**
     * Makes the accepted file the library's original and returns the reference to it.
     *
     * @throws UploadStoreUnavailableException when the store cannot take it right now - the same
     *     temporary condition every read above reports, and never a failure of the application
     *     itself (ADR-0030, Entscheidung 9)
     */
    UploadedOriginalRef store() throws IOException;

    /** The processing is done: the working file is no longer needed, the original stays. */
    void release();

    /** The upload failed: whatever was stored and the working file both go. */
    void discard();
  }
}
