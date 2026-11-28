package io.opaa.compliance;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a configuration key whose default bears on data, visibility, evaluation or data flows
 * (ADR-0052, Entscheidung 9); a changed default fails the build until its manifest {@code settings}
 * entry follows. On a type it marks every key of the type and its nested types, unless a component
 * says otherwise.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.RECORD_COMPONENT, ElementType.FIELD})
public @interface DataImpact {}
