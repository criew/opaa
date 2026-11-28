package io.opaa.prompt;

import io.opaa.api.types.PromptVariableType;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * One variable of a prompt, used as {@code {{name}}}; validity is decided by {@link
 * PromptTemplate#validate}.
 *
 * @param options the choices of a {@link PromptVariableType#SELECT} variable, empty otherwise.
 */
public record PromptVariable(
    String name,
    String label,
    PromptVariableType type,
    boolean required,
    String defaultValue,
    List<String> options) {

  /** Keeps a {@code null} entry, so that validation - not the constructor - refuses it. */
  public PromptVariable {
    options = options == null ? List.of() : Collections.unmodifiableList(new ArrayList<>(options));
  }
}
