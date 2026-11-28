package io.opaa.compliance;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks configuration keys that must be equal on every instance (ADR-0053, Entscheidung 4): they
 * enter the configuration fingerprint, and a differing instance refuses to start. Keys with {@link
 * DataImpact} are installation-wide anyway. On a type it marks every key of the type and its nested
 * types, unless a component carries {@link PerInstance}.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.RECORD_COMPONENT, ElementType.FIELD})
public @interface InstallationWide {

  /**
   * Whether the value is a secret: a refusal names only the key, never the value of this instance.
   */
  boolean secret() default false;
}
