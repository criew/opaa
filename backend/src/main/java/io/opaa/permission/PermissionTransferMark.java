package io.opaa.permission;

import java.time.Instant;
import java.util.UUID;

/**
 * The note an object carries in its sharing view after a transfer (ADR-0036 Entscheidung 10),
 * resolved <b>for one caller</b>. {@code sourceLabel} is {@code null} when the source was a person,
 * a protected group ({@code sourceProtected}) or a group invisible to the caller (Entscheidung 9).
 */
public record PermissionTransferMark(
    UUID transferId, Instant transferredAt, String sourceLabel, boolean sourceProtected) {}
