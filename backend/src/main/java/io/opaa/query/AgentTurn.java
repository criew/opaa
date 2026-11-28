package io.opaa.query;

import io.opaa.chat.Chat;
import io.opaa.chat.ChatNotePoint;
import io.opaa.chat.UsedPrompt;
import io.opaa.metadata.MetadataFilter;
import io.opaa.query.answer.AnswerStreamListener;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * A turn with a chosen agent, as {@link QueryService} hands it to the {@link AgentTurnHandler}
 * after membership, archive, prompt and library checks, with the conversation window seeded.
 *
 * @param spaceInstruction the instruction of the chat's space, {@code null} for none.
 * @param stream the listener of a streamed request, {@code null} otherwise.
 */
public record AgentTurn(
    String question,
    Chat chat,
    UUID organizationId,
    UUID userId,
    Set<UUID> readableLibraryIds,
    UUID agentId,
    String conversationKey,
    List<ChatNotePoint> notePoints,
    String spaceInstruction,
    UsedPrompt usedPrompt,
    MetadataFilter metadataFilter,
    long startTime,
    AnswerStreamListener stream) {}
