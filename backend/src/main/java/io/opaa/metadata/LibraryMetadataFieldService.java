package io.opaa.metadata;

import io.opaa.api.types.AssetRole;
import io.opaa.api.types.DocumentStatus;
import io.opaa.api.types.LibraryMetadataFieldType;
import io.opaa.api.types.LibraryMetadataSchemaChangeKind;
import io.opaa.auth.CurrentUser;
import io.opaa.common.ConflictException;
import io.opaa.common.NotFoundException;
import io.opaa.common.ValidationException;
import io.opaa.knowledge.DocumentRepository;
import io.opaa.knowledge.KnowledgeLibrary;
import io.opaa.knowledge.KnowledgeLibraryRepository;
import io.opaa.knowledge.LibraryAccessService;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Schema of a library's own fields (ADR-0024). Aufnahmeregel: a field must serve filter or
 * Kontextpräfix, at most {@link #MAX_FIELDS} per library. Abbildungsregel: a list value is removed
 * only with a confirmed mapping, affected count known beforehand ({@code ON DELETE RESTRICT}
 * below). Changing needs {@link AssetRole#MANAGER}, reading {@link AssetRole#VIEWER}. A
 * prefix-effective change raises the context-prefix version for the Nachlauf; {@link #changeImpact}
 * names the cost.
 */
@Service
public class LibraryMetadataFieldService {

  /**
   * "Bis zu etwa fünf" of the specification, as a hard bound: every field wants filling on every
   * future document, and the bound is what keeps a schema from growing into fifteen fields nobody
   * maintains.
   */
  public static final int MAX_FIELDS = 5;

  private static final int MAX_VALUES = 100;
  private static final int REMAP_BATCH_SIZE = LibraryMetadataSchemaChangeService.DEFAULT_BATCH_SIZE;

  /** Upper bound of one continuation Charge; the same limit the API schema declares. */
  private static final int MAX_RUN_BATCH_SIZE = 1000;

  /**
   * The correlationRef prefix of the audit events a field deletion writes - one per document, so
   * the manual values of a library stay reconstructible from the audit bestand even after the field
   * that carried them is gone (ADR-0024).
   */
  static final String DELETE_CORRELATION_PREFIX =
      LibraryMetadataSchemaChangeService.DELETE_CORRELATION_PREFIX;

  private static final Pattern FIELD_KEY = Pattern.compile("^[a-z][a-z0-9_]*$");
  private static final Pattern VALUE_CODE = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_.-]*$");

  private final KnowledgeLibraryRepository libraryRepository;
  private final LibraryAccessService accessService;
  private final LibraryMetadataFieldRepository fieldRepository;
  private final LibraryMetadataFieldValueRepository valueRepository;
  private final LibraryMetadataSchemaChangeRepository schemaChangeRepository;
  private final DocumentMetadataValueRepository documentValueRepository;
  private final DocumentRepository documentRepository;
  private final DocumentMetadataService metadataService;
  private final EmbeddingRateEstimator embeddingRateEstimator;
  private final ContextPrefixBacklog contextPrefixBacklog;
  private final LibraryMetadataSchemaChangeService schemaChangeService;
  private final ApplicationEventPublisher eventPublisher;

  public LibraryMetadataFieldService(
      KnowledgeLibraryRepository libraryRepository,
      LibraryAccessService accessService,
      LibraryMetadataFieldRepository fieldRepository,
      LibraryMetadataFieldValueRepository valueRepository,
      LibraryMetadataSchemaChangeRepository schemaChangeRepository,
      DocumentMetadataValueRepository documentValueRepository,
      DocumentRepository documentRepository,
      DocumentMetadataService metadataService,
      EmbeddingRateEstimator embeddingRateEstimator,
      ContextPrefixBacklog contextPrefixBacklog,
      LibraryMetadataSchemaChangeService schemaChangeService,
      ApplicationEventPublisher eventPublisher) {
    this.libraryRepository = libraryRepository;
    this.accessService = accessService;
    this.fieldRepository = fieldRepository;
    this.valueRepository = valueRepository;
    this.schemaChangeRepository = schemaChangeRepository;
    this.documentValueRepository = documentValueRepository;
    this.documentRepository = documentRepository;
    this.metadataService = metadataService;
    this.embeddingRateEstimator = embeddingRateEstimator;
    this.contextPrefixBacklog = contextPrefixBacklog;
    this.schemaChangeService = schemaChangeService;
    this.eventPublisher = eventPublisher;
  }

  /** The library's fields with their configured value lists; readable with {@code VIEWER}. */
  @Transactional(readOnly = true)
  public List<LibraryMetadataFieldDefinition> fieldsOf(UUID libraryId, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.VIEWER);
    return definitionsOf(library.getId());
  }

  /**
   * The whole "Metadatenfelder" section of a library's settings in one read: fields, the
   * Kontextpraefix-Wirkstellen of the core fields and the documents waiting for the Nachlauf. Same
   * {@code VIEWER} bar as {@link #fieldsOf}.
   */
  @Transactional(readOnly = true)
  public LibraryMetadataFieldOverview overviewOf(UUID libraryId, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.VIEWER);
    return new LibraryMetadataFieldOverview(
        definitionsOf(library.getId()),
        CoreContextPrefixSettings.of(library),
        contextPrefixBacklog.pendingDocuments(library.getId()),
        schemaChangeService.pendingChanges(library.getId()));
  }

  /** The fields of several libraries at once - the filter interface's own read. */
  @Transactional(readOnly = true)
  public Map<UUID, List<LibraryMetadataFieldDefinition>> fieldsOfLibraries(Set<UUID> libraryIds) {
    Map<UUID, List<LibraryMetadataFieldDefinition>> byLibrary = new LinkedHashMap<>();
    if (libraryIds.isEmpty()) {
      return byLibrary;
    }
    List<LibraryMetadataField> fields =
        fieldRepository.findByLibraryIdInOrderBySortOrderAscFieldKeyAsc(libraryIds);
    Map<UUID, List<LibraryMetadataFieldValue>> valuesByField = valuesOf(fields);
    for (LibraryMetadataField field : fields) {
      byLibrary
          .computeIfAbsent(field.getLibraryId(), id -> new ArrayList<>())
          .add(
              new LibraryMetadataFieldDefinition(
                  field, valuesByField.getOrDefault(field.getId(), List.of())));
    }
    return byLibrary;
  }

  /**
   * Defines a new field. Rejects a field without a retrieval effect (400), a sixth field (409) and
   * a duplicate key (409).
   */
  @Transactional
  public LibraryMetadataFieldDefinition createField(
      UUID libraryId, LibraryMetadataFieldInput input, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    String key = requireFieldKey(input.fieldKey());
    requireRetrievalEffect(input.filter(), input.contextPrefix());
    String label = requireLabel(input.label(), "Der Feldname");
    if (input.type() == null) {
      throw new ValidationException("Für das Feld ist ein Typ erforderlich");
    }
    String pattern = validatedPattern(input.type(), input.valuePattern());
    if (fieldRepository.countByLibraryId(library.getId()) >= MAX_FIELDS) {
      throw new ConflictException(
          "Eine Bibliothek führt höchstens " + MAX_FIELDS + " eigene Metadatenfelder");
    }
    if (fieldRepository.findByLibraryIdAndFieldKey(library.getId(), key).isPresent()) {
      throw new ConflictException("Das Feld „" + key + "“ gibt es in dieser Bibliothek bereits");
    }
    // After the highest existing position, not after the count: once a field is deleted, a count
    // would hand out a position that is already taken, and the Beleg order would no longer be
    // the order of creation.
    int sortOrder =
        fieldRepository.findByLibraryIdOrderBySortOrderAscFieldKeyAsc(library.getId()).stream()
                .mapToInt(LibraryMetadataField::getSortOrder)
                .max()
                .orElse(0)
            + 10;
    LibraryMetadataField field =
        new LibraryMetadataField(library.getId(), key, input.type(), pattern, sortOrder);
    field.apply(label, input.filter(), input.contextPrefix());
    fieldRepository.save(field);

    List<LibraryMetadataFieldValue> values = new ArrayList<>();
    if (input.type() == LibraryMetadataFieldType.SELECT) {
      if (input.values().isEmpty()) {
        throw new ValidationException("Ein Auswahlfeld braucht mindestens einen Wert");
      }
      Set<String> seen = new LinkedHashSet<>();
      int order = 0;
      for (LibraryMetadataFieldInput.LibraryFieldValueInput value : input.values()) {
        String code = requireValueCode(value.code());
        if (!seen.add(code)) {
          throw new ValidationException("Der Wert „" + code + "“ steht doppelt in der Werteliste");
        }
        order += 10;
        values.add(
            valueRepository.save(
                new LibraryMetadataFieldValue(
                    field.getId(),
                    code,
                    requireLabel(value.label(), "Die Wertebezeichnung"),
                    order)));
      }
      requireValueCount(values.size());
    } else if (!input.values().isEmpty()) {
      throw new ValidationException("Nur ein Auswahlfeld führt eine Werteliste");
    }
    // No marking here on purpose: a field that does not exist yet carries no value on any
    // document, so no document's prefix changes - which is exactly what FIELD_ADDED reports.
    schemaChanged(library);
    return new LibraryMetadataFieldDefinition(field, values);
  }

  /**
   * Changes label and Wirkstellen of an existing field. Type, key and value list are not changed
   * here: the type is what every stored value was checked against, and the list has its own
   * operations with their mapping rule.
   */
  @Transactional
  public LibraryMetadataFieldDefinition updateField(
      UUID libraryId,
      String fieldKey,
      String label,
      boolean filter,
      boolean contextPrefix,
      CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    LibraryMetadataField field = requireField(library, fieldKey);
    requireNoFieldDeletion(field);
    requireRetrievalEffect(filter, contextPrefix);
    boolean wasFilterable = field.isFilterEnabled();
    boolean wasPrefixEffective = field.isContextPrefixEnabled();
    field.apply(requireLabel(label, "Der Feldname"), filter, contextPrefix);
    fieldRepository.save(field);
    if (wasFilterable != filter) {
      // The chunk keys are what both search paths read; a field that stopped filtering must lose
      // them, one that started filtering must gain them on the documents that carry a value.
      rewriteChunksOf(field);
    }
    if (wasPrefixEffective != contextPrefix) {
      // Both directions cost the same, and both cost it for exactly the documents that carry a
      // value: for every other document the prefix is unchanged.
      documentValueRepository.clearContextPrefixStampForField(
          library.getId(), field.documentFieldKey());
    }
    schemaChanged(library);
    return new LibraryMetadataFieldDefinition(field, valuesOfField(field.getId()));
  }

  /** How many documents carry a value of this field - shown before a deletion is confirmed. */
  @Transactional(readOnly = true)
  public long fieldUsage(UUID libraryId, String fieldKey, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    return documentValueRepository.countByLibraryFieldId(requireField(library, fieldKey).getId());
  }

  /**
   * Retires a field and starts emptying every document with a value of it; field, list and values
   * are gone after the last document. Not {@code @Transactional}: the retirement commits alone,
   * each document is emptied in its own transaction with an audit event of its old value under one
   * correlationRef. A retired field's chunk keys stay owned by rewrites; no value can be set.
   */
  public LibraryMetadataSchemaRunResult deleteField(
      UUID libraryId, String fieldKey, CurrentUser caller) {
    return deleteField(libraryId, fieldKey, REMAP_BATCH_SIZE, caller);
  }

  /**
   * The Charge size is a parameter only so a test can prove the resumption without 500 fixtures.
   */
  LibraryMetadataSchemaRunResult deleteField(
      UUID libraryId, String fieldKey, int batchSize, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    LibraryMetadataSchemaChange change = retireForDeletion(library, fieldKey);
    LibraryMetadataSchemaRunResult run =
        schemaChangeService.runBatch(library, change, batchSize, caller);
    schemaChanged(library);
    return run;
  }

  private LibraryMetadataSchemaChange retireForDeletion(KnowledgeLibrary library, String fieldKey) {
    LibraryMetadataField field = requireField(library, fieldKey);
    List<LibraryMetadataSchemaChange> running = schemaChangeRepository.findByFieldId(field.getId());
    for (LibraryMetadataSchemaChange change : running) {
      if (change.getKind() == LibraryMetadataSchemaChangeKind.FIELD_DELETION) {
        return change;
      }
    }
    if (!running.isEmpty()) {
      throw new ConflictException(
          "Für das Feld „"
              + field.getLabel()
              + "“ läuft noch eine Wertabbildung; sie wird erst abgeschlossen");
    }
    return schemaChangeService.retireField(field);
  }

  /**
   * One Charge of the library's pending schema changes - the continuation of a mapping or deletion
   * whose bestand did not fit into the confirming call. Same management right as the confirmation;
   * pausing is not calling again.
   */
  public LibraryMetadataSchemaRunResult runSchemaChanges(
      UUID libraryId, Integer batchSize, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    int size =
        batchSize == null
            ? LibraryMetadataSchemaChangeService.DEFAULT_BATCH_SIZE
            : Math.min(Math.max(batchSize, 1), MAX_RUN_BATCH_SIZE);
    LibraryMetadataSchemaRunResult run = schemaChangeService.runBatch(library, size, caller);
    if (run.processedDocuments() > 0) {
      schemaChanged(library);
    }
    return run;
  }

  /**
   * Every document carrying a value of {@code field}, in pages of {@link #REMAP_BATCH_SIZE}.
   *
   * @param rowsSurvive whether {@code action} keeps the value row; if not, every page is the first
   *     one
   */
  private void forEachDocumentWithAValue(
      LibraryMetadataField field, boolean rowsSurvive, java.util.function.Consumer<UUID> action) {
    int page = 0;
    while (true) {
      List<UUID> documentIds =
          documentValueRepository.findDocumentIdsByLibraryFieldId(
              field.getId(), PageRequest.of(page, REMAP_BATCH_SIZE));
      if (documentIds.isEmpty()) {
        return;
      }
      documentIds.forEach(action);
      if (documentIds.size() < REMAP_BATCH_SIZE) {
        return;
      }
      if (rowsSurvive) {
        page++;
      }
    }
  }

  /** Adds one entry to a SELECT field's value list - no effect on any stored value, no Nachlauf. */
  @Transactional
  public LibraryMetadataFieldDefinition addValue(
      UUID libraryId, String fieldKey, String code, String label, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    LibraryMetadataField field = requireSelectField(library, fieldKey);
    requireNoFieldDeletion(field);
    String validCode = requireValueCode(code);
    if (valueRepository.findByFieldIdAndCode(field.getId(), validCode).isPresent()) {
      throw new ConflictException("Der Wert „" + validCode + "“ steht bereits in der Werteliste");
    }
    List<LibraryMetadataFieldValue> existing = valuesOfField(field.getId());
    requireValueCount(existing.size() + 1);
    int sortOrder =
        existing.stream().mapToInt(LibraryMetadataFieldValue::getSortOrder).max().orElse(0) + 10;
    valueRepository.save(
        new LibraryMetadataFieldValue(
            field.getId(), validCode, requireLabel(label, "Die Wertebezeichnung"), sortOrder));
    schemaChanged(library);
    return new LibraryMetadataFieldDefinition(field, valuesOfField(field.getId()));
  }

  /**
   * Corrects the German label of one list entry. The code stays - it is what documents carry, so
   * relabeling has no Rückwirkung and needs no mapping; replacing a code is a removal with one.
   */
  @Transactional
  public LibraryMetadataFieldDefinition relabelValue(
      UUID libraryId, String fieldKey, String code, String label, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    LibraryMetadataField field = requireSelectField(library, fieldKey);
    LibraryMetadataFieldValue value = requireValue(field, code);
    value.relabel(requireLabel(label, "Die Wertebezeichnung"));
    valueRepository.save(value);
    if (field.isContextPrefixEnabled()) {
      // A document carries the code, so no value moves - but the Kontextpraefix carries the label,
      // so the indexed text of the documents carrying exactly this value does change.
      documentValueRepository.clearContextPrefixStampForValue(library.getId(), value.getId());
    }
    schemaChanged(library);
    return new LibraryMetadataFieldDefinition(field, valuesOfField(field.getId()));
  }

  /**
   * How many documents carry {@code code} - the Folgekosten that stand <b>before</b> the
   * confirmation of a mapping (ADR-0024: "Die Zahl der betroffenen Dokumente steht vor der
   * Bestätigung fest"). A cost of the schema maintenance like {@link #changeImpact}, hence open to
   * the administration as well, not only to the content right.
   */
  @Transactional(readOnly = true)
  public long valueUsage(UUID libraryId, String fieldKey, String code, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.VIEWER);
    LibraryMetadataField field = requireSelectField(library, fieldKey);
    return documentValueRepository.countByLibraryValueId(requireValue(field, code).getId());
  }

  /**
   * Retires {@code code} and starts mapping its documents onto {@code targetCode} ({@code null}:
   * "leer"); the entry is removed after the last document. Not {@code @Transactional}: the
   * retirement commits alone, each document is rewritten and audited in its own transaction under
   * one correlationRef, so the run is resumable. Repeating it resumes; a different target is a
   * conflict.
   */
  public LibraryFieldValueRemapResult remapValue(
      UUID libraryId, String fieldKey, String code, String targetCode, CurrentUser caller) {
    return remapValue(libraryId, fieldKey, code, targetCode, REMAP_BATCH_SIZE, caller);
  }

  /**
   * The Charge size is a parameter only so a test can prove the resumption without 500 fixtures.
   */
  LibraryFieldValueRemapResult remapValue(
      UUID libraryId,
      String fieldKey,
      String code,
      String targetCode,
      int batchSize,
      CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    LibraryMetadataSchemaChange change = retireForRemap(library, fieldKey, code, targetCode);
    LibraryMetadataSchemaRunResult run =
        schemaChangeService.runBatch(library, change, batchSize, caller);
    schemaChanged(library);
    boolean toLeer = change.getTargetValueId() == null;
    // By the change itself, not by the value code: two fields of the same library may carry the
    // same code, and the remainder of another field's remapping does not belong in this answer.
    long remaining =
        run.confirmedChange().map(LibraryMetadataSchemaChangeView::remainingDocuments).orElse(0L);
    return new LibraryFieldValueRemapResult(
        toLeer ? 0 : run.processedDocuments(),
        toLeer ? run.processedDocuments() : 0,
        change.getCorrelationRef(),
        remaining,
        run.confirmedChangeComplete());
  }

  /**
   * Validates the mapping and retires the list entry. A value that is already retired for the same
   * target is returned unchanged - that is what makes a repeated confirmation a resumption instead
   * of a second run; the unique key of the change table decides a race between two confirmations.
   */
  private LibraryMetadataSchemaChange retireForRemap(
      KnowledgeLibrary library, String fieldKey, String code, String targetCode) {
    LibraryMetadataField field = requireSelectField(library, fieldKey);
    LibraryMetadataFieldValue removed = requireValue(field, code);
    LibraryMetadataFieldValue target = null;
    if (targetCode != null) {
      if (targetCode.equals(code)) {
        throw new ValidationException("Ein Wert kann nicht auf sich selbst abgebildet werden");
      }
      target = requireValue(field, targetCode);
    }
    requireNoFieldDeletion(field);
    LibraryMetadataSchemaChange running =
        schemaChangeRepository.findByValueId(removed.getId()).orElse(null);
    if (running != null) {
      UUID targetId = target == null ? null : target.getId();
      if (!java.util.Objects.equals(running.getTargetValueId(), targetId)) {
        throw new ConflictException(
            "Für den Wert „"
                + code
                + "“ läuft bereits eine Abbildung auf ein anderes Ziel; sie wird erst"
                + " abgeschlossen");
      }
      return running;
    }
    if (target != null && schemaChangeRepository.findByValueId(target.getId()).isPresent()) {
      throw new ConflictException(
          "Der Zielwert „" + targetCode + "“ wird gerade selbst abgebildet");
    }
    if (schemaChangeRepository.existsByTargetValueId(removed.getId())) {
      throw new ConflictException(
          "Auf den Wert „" + code + "“ läuft gerade eine Abbildung; sie wird erst abgeschlossen");
    }
    return schemaChangeService.retireValue(removed, target);
  }

  /**
   * The Folgekosten of a planned change to {@code fieldKey} (ADR-0026): affected documents and
   * chunks, the embedding calls that follows and the expected runtime. Read-only - asking costs
   * nothing and changes nothing. {@code fieldKey} names either a core field or one of the library's
   * own fields; the management right is the same bar the change itself needs.
   */
  @Transactional(readOnly = true)
  public MetadataChangeImpact changeImpact(
      UUID libraryId, String fieldKey, MetadataChangeKind kind, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    if (kind == MetadataChangeKind.VALUE_ADDED || kind == MetadataChangeKind.FIELD_ADDED) {
      // Extending a list has no rueckwirkung on a stored value, and a field that does not exist yet
      // carries none - the two change kinds that are free whatever the Wirkstellen
      // are.
      // A new field starts costing only once values reach it, one document at a time.
      return MetadataChangeImpact.free(embeddingRateEstimator.rateSource());
    }
    CoreMetadataField coreField = CoreMetadataField.fromKey(fieldKey).orElse(null);
    boolean prefixEffective;
    DocumentMetadataValueRepository.FieldImpactCount count;
    if (coreField != null) {
      if (kind == MetadataChangeKind.FIELD_REMOVED || kind == MetadataChangeKind.VALUE_REMOVED) {
        throw new ValidationException("Ein Kernfeld kann nicht entfernt werden");
      }
      prefixEffective = true;
      count =
          documentValueRepository.impactOfField(
              library.getId(), DocumentStatus.INDEXED, coreField.key());
    } else {
      LibraryMetadataField field = requireField(library, fieldKey);
      prefixEffective =
          kind == MetadataChangeKind.CONTEXT_PREFIX_ENABLED
              || kind == MetadataChangeKind.CONTEXT_PREFIX_DISABLED
              || field.isContextPrefixEnabled();
      // A value mapping named without its value is answered with the whole field's usage - the
      // honest upper bound; the exact figure comes from valueChangeImpact, which knows the value.
      count =
          documentValueRepository.impactOfField(
              library.getId(), DocumentStatus.INDEXED, field.documentFieldKey());
    }
    return impactOf(count, prefixEffective);
  }

  /**
   * The Folgekosten of removing exactly {@code code} from a SELECT field's list - the number behind
   * the Abbildungsdialog, and the re-embedding it costs when the field is prefix-effective.
   */
  @Transactional(readOnly = true)
  public MetadataChangeImpact valueChangeImpact(
      UUID libraryId, String fieldKey, String code, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    LibraryMetadataField field = requireSelectField(library, fieldKey);
    LibraryMetadataFieldValue value = requireValue(field, code);
    return impactOf(
        documentValueRepository.impactOfValue(
            library.getId(), DocumentStatus.INDEXED, value.getId()),
        field.isContextPrefixEnabled());
  }

  private MetadataChangeImpact impactOf(
      DocumentMetadataValueRepository.FieldImpactCount count, boolean prefixEffective) {
    long documents = count == null ? 0 : count.getDocumentCount();
    long chunks =
        !prefixEffective || count == null || count.getChunkCount() == null
            ? 0
            : count.getChunkCount();
    return new MetadataChangeImpact(
        documents,
        chunks,
        chunks,
        embeddingRateEstimator.estimatedSeconds(chunks),
        prefixEffective && documents > 0,
        embeddingRateEstimator.rateSource());
  }

  /** The Kontextpraefix-Wirkstellen of the core fields, as configured for this library. */
  @Transactional(readOnly = true)
  public CoreContextPrefixSettings coreContextPrefix(UUID libraryId, CurrentUser caller) {
    return CoreContextPrefixSettings.of(requireLibrary(libraryId, caller, AssetRole.VIEWER));
  }

  /**
   * Switches the Kontextpraefix-Wirkstelle of Dokumentart and Datum/Stand and hands exactly the
   * documents carrying a value for a switched field to the Nachlauf; it starts nothing - that is a
   * separate, explicit release on the administration page.
   */
  @Transactional
  public CoreContextPrefixSettings updateCoreContextPrefix(
      UUID libraryId, boolean documentType, boolean documentDate, CurrentUser caller) {
    KnowledgeLibrary library = requireLibrary(libraryId, caller, AssetRole.MANAGER);
    boolean typeSwitched = library.isCoreContextPrefixDocumentType() != documentType;
    boolean dateSwitched = library.isCoreContextPrefixDocumentDate() != documentDate;
    if (library.applyCoreContextPrefix(documentType, documentDate)) {
      libraryRepository.save(library);
      if (typeSwitched) {
        documentValueRepository.clearContextPrefixStampForField(
            library.getId(), CoreMetadataField.DOCUMENT_TYPE.key());
      }
      if (dateSwitched) {
        documentValueRepository.clearContextPrefixStampForField(
            library.getId(), CoreMetadataField.DOCUMENT_DATE.key());
      }
      schemaChanged(library);
    }
    return CoreContextPrefixSettings.of(library);
  }

  /**
   * Announces the schema change so every derived view is rebuilt - today the per-person filter
   * options cache, whose entries would otherwise offer a removed value (or hide a new field) for up
   * to its TTL. Published on the transaction, delivered after it completes.
   */
  private void schemaChanged(KnowledgeLibrary library) {
    eventPublisher.publishEvent(new LibraryMetadataSchemaChanged(library.getId()));
  }

  /** A retired field takes no further schema operation - its deletion runs to its end first. */
  private void requireNoFieldDeletion(LibraryMetadataField field) {
    for (LibraryMetadataSchemaChange change : schemaChangeRepository.findByFieldId(field.getId())) {
      if (change.getKind() == LibraryMetadataSchemaChangeKind.FIELD_DELETION) {
        throw new ConflictException("Das Feld „" + field.getLabel() + "“ wird gerade gelöscht");
      }
    }
  }

  private void rewriteChunksOf(LibraryMetadataField field) {
    forEachDocumentWithAValue(
        field,
        true,
        documentId ->
            documentRepository
                .findById(documentId)
                .ifPresent(metadataService::rewriteChunkMetadata));
  }

  /**
   * The library's fields with their value lists and the schema changes running on each of them - a
   * retired value and a retired field are part of what a reader must see, or the Oberfläche offers
   * an entry that is on its way out.
   */
  private List<LibraryMetadataFieldDefinition> definitionsOf(UUID libraryId) {
    List<LibraryMetadataField> fields =
        fieldRepository.findByLibraryIdOrderBySortOrderAscFieldKeyAsc(libraryId);
    Map<UUID, List<LibraryMetadataFieldValue>> valuesByField = valuesOf(fields);
    Map<String, List<LibraryMetadataSchemaChangeView>> changesByFieldKey = new LinkedHashMap<>();
    for (LibraryMetadataSchemaChangeView change : schemaChangeService.pendingChanges(libraryId)) {
      changesByFieldKey.computeIfAbsent(change.fieldKey(), key -> new ArrayList<>()).add(change);
    }
    List<LibraryMetadataFieldDefinition> definitions = new ArrayList<>();
    for (LibraryMetadataField field : fields) {
      definitions.add(
          new LibraryMetadataFieldDefinition(
              field,
              valuesByField.getOrDefault(field.getId(), List.of()),
              changesByFieldKey.getOrDefault(field.getFieldKey(), List.of())));
    }
    return definitions;
  }

  private Map<UUID, List<LibraryMetadataFieldValue>> valuesOf(List<LibraryMetadataField> fields) {
    Map<UUID, List<LibraryMetadataFieldValue>> byField = new LinkedHashMap<>();
    if (fields.isEmpty()) {
      return byField;
    }
    List<UUID> ids = fields.stream().map(LibraryMetadataField::getId).toList();
    for (LibraryMetadataFieldValue value :
        valueRepository.findByFieldIdInOrderBySortOrderAscCodeAsc(ids)) {
      byField.computeIfAbsent(value.getFieldId(), id -> new ArrayList<>()).add(value);
    }
    return byField;
  }

  private List<LibraryMetadataFieldValue> valuesOfField(UUID fieldId) {
    return valueRepository.findByFieldIdOrderBySortOrderAscCodeAsc(fieldId);
  }

  private KnowledgeLibrary requireLibrary(UUID libraryId, CurrentUser caller, AssetRole required) {
    KnowledgeLibrary library =
        libraryRepository.requireInOrganization(libraryId, caller.organizationId());
    accessService.requireRole(library, caller.id(), caller.isSystemAdmin(), required);
    return library;
  }

  private LibraryMetadataField requireField(KnowledgeLibrary library, String fieldKey) {
    String key = LibraryMetadataFieldKeys.fieldKeyOf(fieldKey).orElse(fieldKey);
    return fieldRepository
        .findByLibraryIdAndFieldKey(library.getId(), key)
        .orElseThrow(() -> new NotFoundException("Metadatenfeld nicht gefunden"));
  }

  private LibraryMetadataField requireSelectField(KnowledgeLibrary library, String fieldKey) {
    LibraryMetadataField field = requireField(library, fieldKey);
    if (field.getType() != LibraryMetadataFieldType.SELECT) {
      throw new ValidationException(
          "Nur ein Auswahlfeld führt eine Werteliste (Feld " + field.getLabel() + ")");
    }
    return field;
  }

  private LibraryMetadataFieldValue requireValue(LibraryMetadataField field, String code) {
    return valueRepository
        .findByFieldIdAndCode(field.getId(), code)
        .orElseThrow(() -> new NotFoundException("Wert nicht gefunden: " + code));
  }

  private static void requireRetrievalEffect(boolean filter, boolean contextPrefix) {
    if (!filter && !contextPrefix) {
      throw new ValidationException(
          "Jedes Feld muss mindestens im Filter oder im Kontextpräfix wirken");
    }
  }

  private static String requireFieldKey(String fieldKey) {
    String key = fieldKey == null ? "" : fieldKey.strip();
    if (!FIELD_KEY.matcher(key).matches() || key.length() > 50) {
      throw new ValidationException(
          "Der Feldschlüssel besteht aus Kleinbuchstaben, Ziffern und Unterstrichen"
              + " und beginnt mit einem Buchstaben");
    }
    return key;
  }

  private static String requireValueCode(String code) {
    String value = code == null ? "" : code.strip();
    if (!VALUE_CODE.matcher(value).matches() || value.length() > 50) {
      throw new ValidationException(
          "Ein Wertecode besteht aus Buchstaben, Ziffern, Punkt, Bindestrich und Unterstrich");
    }
    return value;
  }

  private static String requireLabel(String label, String what) {
    String value = label == null ? "" : label.strip();
    if (value.isEmpty()) {
      throw new ValidationException(what + " darf nicht leer sein");
    }
    if (value.length() > 100) {
      throw new ValidationException(what + " darf höchstens 100 Zeichen lang sein");
    }
    return value;
  }

  private static void requireValueCount(int count) {
    if (count > MAX_VALUES) {
      throw new ValidationException("Eine Werteliste führt höchstens " + MAX_VALUES + " Werte");
    }
  }

  /**
   * The pattern belongs to a PATTERN field and only to one; it must compile, because every value of
   * the field is checked against it.
   */
  private static String validatedPattern(LibraryMetadataFieldType type, String pattern) {
    if (type != LibraryMetadataFieldType.PATTERN) {
      if (pattern != null && !pattern.isBlank()) {
        throw new ValidationException(
            "Nur ein Feld vom Typ „Kennung nach Muster“ trägt ein Muster");
      }
      return null;
    }
    if (pattern == null || pattern.isBlank()) {
      throw new ValidationException("Ein Feld vom Typ „Kennung nach Muster“ braucht ein Muster");
    }
    String value = pattern.strip();
    if (value.length() > 200) {
      throw new ValidationException("Das Muster darf höchstens 200 Zeichen lang sein");
    }
    Pattern compiled;
    try {
      compiled = Pattern.compile(value);
    } catch (PatternSyntaxException e) {
      throw new ValidationException("Das Muster ist ungültig: " + e.getDescription());
    }
    // The management right is no trust boundary - every user may create a library and owns it - so
    // a pattern is user input and is refused here if it cannot be evaluated within the step budget
    // (BoundedRegex). Every value check runs under the same budget.
    BoundedRegex.requireEvaluableWithinBudget(value, compiled);
    return value;
  }
}
