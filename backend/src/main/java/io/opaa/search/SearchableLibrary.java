package io.opaa.search;

import java.util.UUID;

/**
 * One library of the effective view as the listing path returns it: name and description, so a
 * foreign model can decide whether a question belongs here.
 */
public record SearchableLibrary(UUID id, String name, String description) {}
