package io.opaa.chat;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * The version stamp (Fassungsstempel) of an agent answer (ADR-0070, Entscheidung 4, Bestand a):
 * revision, libraries, templates and model as at run time; always an unchecked draft.
 *
 * @param libraries by id and name, sorted by name, never one the asker could not read.
 * @param model the chat model's identifier, {@code null} when unknown.
 */
public record AgentRunStamp(
    int agentRevision,
    List<SearchedLibraryRef> libraries,
    List<TemplateRef> templates,
    String model) {

  /** The draft notice an answer, its copy or export and a result file carry, in one wording. */
  public static final String DRAFT_NOTICE = "KI-generierter Entwurf, nicht geprüft";

  /**
   * Control and format characters and the Unicode line and paragraph breaks: in a name they would
   * break the XML of a result file or, as direction controls, reorder the draft notice.
   */
  private static final Pattern INVISIBLE_IN_NAME =
      Pattern.compile("[\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}]");

  public AgentRunStamp {
    libraries = libraries == null ? List.of() : List.copyOf(libraries);
    templates = templates == null ? List.of() : List.copyOf(templates);
  }

  /** This stamp with {@code template} added once; a template filled twice is named once. */
  public AgentRunStamp withTemplate(TemplateRef template) {
    if (templates.contains(template)) {
      return this;
    }
    List<TemplateRef> more = new ArrayList<>(templates);
    more.add(template);
    return new AgentRunStamp(agentRevision, libraries, more, model);
  }

  /**
   * The draft notice with agent and revision: for a copied or exported answer and as the one line
   * in every footer of a result file, whose document properties carry {@link #documentText} in
   * full.
   */
  public String shortText(String agentName) {
    return DRAFT_NOTICE + agentText(agentName);
  }

  /**
   * The full stamp as one line for a result file, led by the draft notice: written into its
   * document properties, so it travels with the file as a machine-readable mark; the footers show
   * {@link #shortText} only. {@code filled} is the template of this file, {@code null} for none.
   * Names and model carry no control, format or break characters.
   */
  public String documentText(String agentName, TemplateRef filled) {
    StringBuilder text = new StringBuilder(DRAFT_NOTICE).append(agentText(agentName));
    if (filled != null) {
      text.append(" · Vorlage „")
          .append(plain(filled.name()))
          .append("“, Fassung ")
          .append(filled.revision());
    }
    if (!libraries.isEmpty()) {
      text.append(" · Bibliotheken: ")
          .append(
              libraries.stream()
                  .map(library -> plain(library.name()))
                  .collect(Collectors.joining(", ")));
    }
    if (model != null && !model.isBlank()) {
      text.append(" · Modell ").append(plain(model));
    }
    return text.toString();
  }

  private String agentText(String agentName) {
    String name = plain(agentName);
    String agent = name.isEmpty() ? " · Agent" : " · Agent „" + name + "“";
    return agent + ", Fassung " + agentRevision;
  }

  private static String plain(String text) {
    return text == null ? "" : INVISIBLE_IN_NAME.matcher(text).replaceAll(" ").trim();
  }

  /** A filled template by id, name at the time and the revision filled. */
  public record TemplateRef(UUID id, String name, int revision) {}
}
