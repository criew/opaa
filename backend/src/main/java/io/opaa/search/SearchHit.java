package io.opaa.search;

import io.opaa.chat.ChatSourceMetadataEntry;
import java.util.List;
import java.util.UUID;

/**
 * One retrieved passage as the reading path returns it.
 *
 * @param hitId the chunk id, stable and unguessable, a second layer behind the permission filter
 * @param relevanceScore reciprocal of the 1-based rank, as a Beleg of {@code POST /api/v1/query}
 * @param downloadable library in the request's view; decided in {@link SearchService}
 */
public record SearchHit(
    String hitId,
    String title,
    String excerpt,
    UUID libraryId,
    String libraryName,
    UUID documentId,
    String fileName,
    Integer chunkIndex,
    String location,
    List<ChatSourceMetadataEntry> metadata,
    double relevanceScore,
    boolean downloadable) {}
