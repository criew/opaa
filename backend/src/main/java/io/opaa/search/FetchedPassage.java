package io.opaa.search;

import io.opaa.chat.ChatSourceMetadataEntry;
import java.util.List;
import java.util.UUID;

/**
 * The text behind one hit: the passage with its neighbours, or on request the whole document.
 *
 * @param truncated whether {@code text} was cut at {@code characterLimit}, possible on both paths
 * @param downloadable library in the request's view; decided in {@link PassageFetchService}
 */
public record FetchedPassage(
    String hitId,
    UUID documentId,
    String fileName,
    String title,
    UUID libraryId,
    String libraryName,
    Integer chunkIndex,
    String location,
    List<String> headingPath,
    String text,
    boolean whole,
    boolean truncated,
    int characterLimit,
    List<ChatSourceMetadataEntry> metadata,
    boolean downloadable) {}
