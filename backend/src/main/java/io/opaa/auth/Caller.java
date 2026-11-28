package io.opaa.auth;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a controller parameter to be resolved by {@link CurrentUserArgumentResolver}. Required: an
 * unannotated {@link CurrentUser} could be bound by {@code ModelAttributeMethodProcessor} from
 * request parameters (e.g. {@code ?systemRole=SYSTEM_ADMIN}) if the resolver is missing; with the
 * annotation such a misconfiguration fails the request instead.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.PARAMETER)
public @interface Caller {}
