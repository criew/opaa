package io.opaa.searchadmin;

import io.opaa.api.types.ModelRole;
import io.opaa.api.types.ModelRoleCondition;

/**
 * One model role's operational state. Carries no access key in any form.
 *
 * @param endpoint base address, or {@code null} while the role is unbelegt.
 * @param detail the German explanation, never a raw exception message.
 */
public record ModelRoleStatus(
    ModelRole role,
    ModelRoleCondition condition,
    String endpoint,
    String modelIdentifier,
    String detail) {}
