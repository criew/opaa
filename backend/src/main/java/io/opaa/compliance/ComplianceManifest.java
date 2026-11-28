package io.opaa.compliance;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.Map;

/**
 * The compliance fact manifest (ADR-0052), one YAML file per area under {@code
 * compliance/manifest/}, merged by {@link ComplianceManifestLoader}. The nested records are the
 * schema: {@code @NotBlank}, {@code @NotNull}, {@code @NotEmpty} mark mandatory fields, unknown
 * keys are rejected. Keys are code identifiers, values German text; {@code area} is the file name,
 * set by the loader.
 */
public record ComplianceManifest(
    Map<String, String> areas,
    List<DataEntry> data,
    List<NonPersonalTable> nonPersonalTables,
    List<AuditEventEntry> auditEvents,
    List<RoleEntry> roles,
    List<RoleEntry> capabilities,
    List<SettingEntry> settings,
    List<PromptEntry> prompts,
    List<DataFlowEntry> dataFlows,
    List<AiFunctionEntry> aiFunctions) {

  public ComplianceManifest {
    areas = Map.copyOf(areas);
    data = List.copyOf(data);
    nonPersonalTables = List.copyOf(nonPersonalTables);
    auditEvents = List.copyOf(auditEvents);
    roles = List.copyOf(roles);
    capabilities = List.copyOf(capabilities);
    settings = List.copyOf(settings);
    prompts = List.copyOf(prompts);
    dataFlows = List.copyOf(dataFlows);
    aiFunctions = List.copyOf(aiFunctions);
  }

  /** How closely a datum points at a person ("Personenbezug"). */
  public enum PersonalReference {
    /** No person can be identified from it. */
    NONE,
    /** Identifies a person or is linkable to one (id, pseudonym, name, address, free text). */
    IDENTIFIABLE,
    /** Describes what a person did or when - the kind of data an employee council weighs. */
    EMPLOYEE
  }

  /** Where a datum can be read ("Zugriffsweg"). */
  public enum AccessPath {
    UI,
    API,
    EXPORT,
    /** Directly in the application database. */
    DATABASE,
    /**
     * Directly in a store the operator runs outside the database: file system, object store, log.
     */
    STORAGE
  }

  /** What a default bears on ("Bezug"). */
  public enum Bearing {
    DATA,
    VISIBILITY,
    EVALUATION,
    DATA_FLOW
  }

  /** What a model produces in an {@link AiFunctionEntry}. */
  public enum OutputKind {
    TEXT,
    AUDIO,
    IMAGE
  }

  /** The kind of counterpart a {@link DataFlowEntry} reaches, one group per kind. */
  public enum DataFlowGroup {
    /** A model role or a model endpoint the administration checks. */
    MODEL,
    /** A source of a library, the authorization or token server of a connection, an MCP server. */
    CONNECTOR,
    /** The mail server. */
    MAIL,
    /** An identity provider or the directory behind it. */
    IDENTITY,
    /** A store holding data of the installation itself. */
    STORAGE,
    /** A security service of the operator, such as a malware scanner. */
    SECURITY,
    /** A monitoring service of the operator, such as a trace collector. */
    OPERATIONS
  }

  /** Where the value of a setting is held. */
  public enum SettingSource {
    /** A Spring property, key as in {@code application.yml}. */
    PROPERTY,
    /** A column of a settings table changed in the administration, key {@code table.column}. */
    DATABASE,
    /** A constant in the code, key {@code fully.qualified.Class#FIELD}. */
    CONSTANT
  }

  /**
   * Shared mandatory facts of a stored datum; {@link DataEntry} and {@link AuditEventEntry} carry
   * them.
   */
  public interface DataFacts {
    String area();

    String id();

    String purpose();

    PersonalReference personalReference();

    String storage();

    Retention retention();

    List<String> visibility();

    List<AccessPath> accessPaths();

    String deletion();

    String evaluations();

    List<String> notes();
  }

  /**
   * How long a datum is kept.
   *
   * @param rule the period in words, or the event that ends it
   * @param settings keys of {@link SettingEntry settings} that set the period; empty when nothing
   *     configures it
   */
  public record Retention(@NotBlank String rule, @NotNull List<@NotBlank String> settings) {}

  /**
   * A table of the schema with every one of its columns, split by whether it points at a person.
   *
   * @param nonPersonalColumns the remaining columns; absent when every column points at a person
   * @param person how a row reaches a person ("Weg zur Person"), or why the table is left out;
   *     mandatory
   */
  public record TableRef(
      @NotBlank String name,
      @NotNull List<@NotBlank String> personalColumns,
      List<@NotBlank String> nonPersonalColumns,
      @Valid PersonPath person) {

    /**
     * The columns the self-disclosure of a person holds: the personal columns minus those excluded
     * by {@link PersonPath#excludedColumns()}; none when the table has no path to the person. A new
     * personal column is therefore part of the disclosure until it is excluded with a reason.
     */
    public List<String> disclosedColumns() {
      if (person == null || !person.reachesPerson()) {
        return List.of();
      }
      Map<String, String> excluded = person.excludedColumnsOrEmpty();
      return personalColumns.stream().filter(column -> !excluded.containsKey(column)).toList();
    }
  }

  /**
   * How the rows of a table reach a person ("Weg zur Person"): by {@code columns}, by {@code via}
   * (another table with a path of its own) or both, or {@code excluded} with a German reason.
   * {@code excludedColumns} (column to reason) is only allowed with {@code columns} or {@code via};
   * {@code note} says what the path does not say by itself.
   */
  public record PersonPath(
      List<@NotBlank String> columns,
      String via,
      String excluded,
      Map<@NotBlank String, @NotBlank String> excludedColumns,
      String note) {

    /** Whether a row reaches the person, through its own columns or another table. */
    public boolean reachesPerson() {
      return (columns != null && !columns.isEmpty()) || (via != null && !via.isBlank());
    }

    /** {@link #excludedColumns()}, empty when absent. */
    public Map<String, String> excludedColumnsOrEmpty() {
      return excludedColumns == null ? Map.of() : excludedColumns;
    }
  }

  /**
   * A category of stored data ("Datum"); {@code tables} is empty for data outside the database. A
   * datum with a table reaching the person is a self-disclosure category named by its {@code id}.
   *
   * @param personExcluded why a datum without table is left out; only and always when tables is
   *     empty
   */
  public record DataEntry(
      @NotBlank String area,
      @NotBlank @Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*") String id,
      @NotBlank String title,
      @NotBlank String purpose,
      @NotNull PersonalReference personalReference,
      @NotNull List<@Valid TableRef> tables,
      @NotBlank String storage,
      @NotNull @Valid Retention retention,
      @NotEmpty List<@NotBlank String> visibility,
      @NotEmpty List<@NotNull AccessPath> accessPaths,
      @NotBlank String deletion,
      @NotBlank String evaluations,
      List<@NotBlank String> notes,
      String personExcluded)
      implements DataFacts {

    /** Whether the datum is a category of the self-disclosure. */
    public boolean selfDisclosed() {
      return tables.stream().anyMatch(t -> t.person() != null && t.person().reachesPerson());
    }
  }

  /**
   * A table without any column pointing at a person, marked as such as a whole; {@code columns}
   * names all of them, so a new column is a conscious decision.
   */
  public record NonPersonalTable(String area, String table, List<String> columns) {}

  /**
   * One {@code AuditEventType} value; the shared facts come from the {@code defaults} of its file.
   *
   * @param details what {@code before}, {@code after}, subject and reason hold for this event
   * @param payloadKeys the keys {@code before} and {@code after} may hold; none when missing
   */
  public record AuditEventEntry(
      @NotBlank String area,
      @NotBlank String id,
      @NotBlank String trigger,
      @NotEmpty List<@NotBlank String> recordFields,
      @NotEmpty List<@NotBlank String> readers,
      String details,
      List<@NotBlank String> payloadKeys,
      @NotBlank String purpose,
      @NotNull PersonalReference personalReference,
      @NotBlank String storage,
      @NotNull @Valid Retention retention,
      @NotEmpty List<@NotBlank String> visibility,
      @NotEmpty List<@NotNull AccessPath> accessPaths,
      @NotBlank String deletion,
      @NotBlank String evaluations,
      List<@NotBlank String> notes)
      implements DataFacts {}

  /**
   * A {@code SystemRole} or {@code Capability} value.
   *
   * @param seesAboutOthers what the holder sees about other persons ("was sieht wer über mich")
   */
  public record RoleEntry(
      @NotBlank String area,
      @NotBlank String id,
      @NotBlank String seesAboutOthers,
      List<@NotBlank String> notes) {}

  /**
   * A default with effect on data, visibility, evaluation or data flows ("Voreinstellung"),
   * including retention periods ({@link Retention#settings()}) and standard models.
   *
   * @param defaultValue the delivered value; for a {@code PROPERTY} the base {@code
   *     application.yml} without environment, {@code ""} when empty
   */
  public record SettingEntry(
      @NotBlank String area,
      @NotBlank String key,
      @NotNull SettingSource source,
      @NotNull String defaultValue,
      String range,
      @NotBlank String effect,
      @NotEmpty List<@NotNull Bearing> bearings,
      @Valid HelmValue helm,
      List<@NotBlank String> notes) {}

  /**
   * The value of the Helm chart's {@code values.yaml} that sets a key of a {@link SettingEntry}.
   *
   * @param values the dotted path in {@code values.yaml}
   * @param defaultValue its default there, a list joined by commas and {@code ""} for an empty one
   */
  public record HelmValue(@NotBlank String values, @NotNull String defaultValue) {}

  /**
   * A system prompt sent to a model, held in code ({@code classes}, {@code resources} or both) or
   * as a migration default {@code databaseDefault} ({@code table.column}); exactly one of the two.
   * {@code sha256} is {@link PromptChecksum#of(PromptEntry)}, so a changed wording changes the
   * checksum.
   */
  public record PromptEntry(
      @NotBlank String area,
      @NotBlank String id,
      @NotBlank String purpose,
      List<@NotBlank String> classes,
      List<@NotBlank String> resources,
      String databaseDefault,
      @NotBlank @Pattern(regexp = "[0-9a-f]{64}") String sha256,
      List<@NotBlank String> notes) {

    /** Validated as property {@code locatedOnce}. */
    @AssertTrue
    public boolean isLocatedOnce() {
      boolean inCode =
          (classes != null && !classes.isEmpty()) || (resources != null && !resources.isEmpty());
      boolean inDatabase = databaseDefault != null && !databaseDefault.isBlank();
      return inCode != inDatabase;
    }
  }

  /**
   * A kind of data leaving the installation ("ausgehender Datenfluss").
   *
   * @param group the kind of counterpart, grouping the flow in the overview diagram
   * @param viaOutboundProxy whether it takes the configured outbound proxy for a non-excluded
   *     target
   */
  public record DataFlowEntry(
      @NotBlank String area,
      @NotBlank String id,
      @NotNull DataFlowGroup group,
      @NotNull Boolean viaOutboundProxy,
      @NotBlank String target,
      @NotBlank String data,
      @NotBlank String trigger,
      @NotBlank String switchOff,
      @NotNull List<@NotBlank String> settings,
      List<@NotBlank String> notes) {}

  /**
   * A function in which a model produces output ("KI-Funktion"): the facts an authority needs to
   * classify it under the AI Act itself; the classification has no field here.
   *
   * @param labelling how the output is marked as generated (Art. 50), or that it is not
   */
  public record AiFunctionEntry(
      @NotBlank String area,
      @NotBlank String id,
      @NotBlank String purpose,
      @NotNull OutputKind outputKind,
      @NotNull Boolean interactsWithPersons,
      @NotNull Boolean assessesPersons,
      @NotBlank String labelling,
      @NotNull List<@NotBlank String> prompts,
      List<@NotBlank String> notes) {}
}
