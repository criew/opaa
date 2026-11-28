package io.opaa.compliance;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks configuration keys whose value may differ between instances (ADR-0053, Entscheidung 4); they
 * stay out of the configuration fingerprint. On a type it covers its keys and nested types unless a
 * component carries {@link InstallationWide}; a key with {@link DataImpact} is installation-wide
 * regardless.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.RECORD_COMPONENT, ElementType.FIELD})
public @interface PerInstance {

  /** Why the marked keys may differ between instances, in a few English words. */
  String value();
}
