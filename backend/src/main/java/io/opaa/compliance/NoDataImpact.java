package io.opaa.compliance;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks keys whose defaults bear on no data, visibility, evaluation or data flow (ADR-0052,
 * Entscheidung 9). On a type it covers its keys and nested types; on a
 * {@code @ConfigurationProperties} type not keys ending in {@code enabled}, {@code model}, {@code
 * url}, {@code uri}, {@code endpoint}, {@code days}, {@code months}, {@code hours}, {@code minutes}
 * or {@code ttl}, keys naming a lifetime, retention or interval, nor {@code Duration}/{@code
 * Period} components: those carry their own marker.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.RECORD_COMPONENT, ElementType.FIELD})
public @interface NoDataImpact {

  /** Why no default of the marked keys bears on data, in a few English words. */
  String value();
}
