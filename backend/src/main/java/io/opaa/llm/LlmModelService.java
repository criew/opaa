package io.opaa.llm;

import io.opaa.api.types.AuditEventType;
import io.opaa.api.types.AuditObjectType;
import io.opaa.api.types.AuditOutcome;
import io.opaa.api.types.ToolCapability;
import io.opaa.api.types.ToolCapabilityBasis;
import io.opaa.audit.AuditEvent;
import io.opaa.audit.AuditEventRecorder;
import io.opaa.audit.AuditSecretChange;
import io.opaa.common.ConflictException;
import io.opaa.common.NotFoundException;
import io.opaa.common.ValidationException;
import io.opaa.security.SettingsEncryptor;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reads and changes the managed chat models (ADR-0067). The API key is write-only: stored only as
 * {@link SettingsEncryptor#encrypt}, never returned decrypted. Every change, tool capability
 * included, is audited ({@code LLM_MODEL_*}) with before/after maps that only say whether a key is
 * set. New addresses pass {@link ModelAddressPolicy} before the transaction opens.
 */
@Service
public class LlmModelService {

  private static final String OBJECT_LABEL_PREFIX = "Chat-Modell";

  static final String STALE_COMBINATION_MESSAGE =
      "Das Modell wurde inzwischen geändert: Basis-Adresse oder Modell-Kennung stimmen nicht mehr"
          + " mit der geprüften Kombination überein. Bitte die Liste neu laden und erneut prüfen.";

  static final String KEY_DOES_NOT_FOLLOW_MESSAGE =
      "Die Basis-Adresse hat sich geändert: Bitte den API-Schlüssel erneut eingeben oder den"
          + " gespeicherten Schlüssel entfernen, damit er nicht an die neue Adresse gesendet wird.";

  private final LlmModelRepository repository;
  private final SettingsEncryptor settingsEncryptor;
  private final AuditEventRecorder auditEventRecorder;
  private final ApplicationEventPublisher eventPublisher;
  private final ModelAddressPolicy modelAddresses;
  private final TransactionTemplate transactions;
  private final Clock clock;

  public LlmModelService(
      LlmModelRepository repository,
      SettingsEncryptor settingsEncryptor,
      AuditEventRecorder auditEventRecorder,
      ApplicationEventPublisher eventPublisher,
      ModelAddressPolicy modelAddresses,
      PlatformTransactionManager transactionManager,
      Clock clock) {
    this.repository = repository;
    this.settingsEncryptor = settingsEncryptor;
    this.auditEventRecorder = auditEventRecorder;
    this.eventPublisher = eventPublisher;
    this.modelAddresses = modelAddresses;
    this.transactions = new TransactionTemplate(transactionManager);
    this.clock = clock;
  }

  /** Whether any chat model exists, active or not: a sign of a database already in use. */
  @Transactional(readOnly = true)
  public boolean anyModelExists() {
    return repository.count() > 0;
  }

  /** Whether a chat model is active, so questions can be answered; reads the table, no endpoint. */
  @Transactional(readOnly = true)
  public boolean hasActiveModel() {
    return !repository.findAllByActiveTrue().isEmpty();
  }

  @Transactional(readOnly = true)
  public List<LlmModel> listModels() {
    return repository.findAllByOrderByDisplayNameAsc();
  }

  @Transactional(readOnly = true)
  public LlmModel getModel(UUID id) {
    return repository.findById(id).orElseThrow(() -> notFound(id));
  }

  /**
   * Creates a new model, inactive by default - {@link #activateModel} is the only way a model
   * becomes the systemwide active one, so creating and activating are always two distinguishable
   * audit events even when a caller does both in the same request.
   */
  public LlmModel createModel(
      UUID organizationId,
      UUID actorUserId,
      String displayName,
      String baseUrl,
      String modelIdentifier,
      BigDecimal temperature,
      int maxTokens,
      String apiKey) {
    requireBaseUrlWithoutCredentials(baseUrl);
    requireAllowedAddress(baseUrl, null);
    return transactions.execute(
        status -> {
          UUID id = UUID.randomUUID();
          LlmModel model =
              new LlmModel(
                  id,
                  displayName,
                  baseUrl,
                  modelIdentifier,
                  temperature,
                  maxTokens,
                  settingsEncryptor.encrypt(apiKey, LlmEncryptedColumns.CHAT_MODEL_KEY.row(id)));
          repository.save(model);
          Map<String, Object> after = auditState(model);
          AuditSecretChange.put(after, "apiKey", null, model.getApiKeyCiphertext());
          recordChange(
              organizationId, actorUserId, AuditEventType.LLM_MODEL_CREATED, model, null, after);
          return model;
        });
  }

  /**
   * Replaces every editable field. {@code apiKey}: {@code null} keeps the stored key (same endpoint
   * only, else 400), blank clears it, any other value replaces it. Invalidates {@link
   * ActiveChatModelResolver}'s cache when {@code id} is active. A changed base URL or model
   * identifier resets the tool capability to {@link ToolCapability#UNVERIFIED}.
   */
  public LlmModel updateModel(
      UUID organizationId,
      UUID actorUserId,
      UUID id,
      String displayName,
      String baseUrl,
      String modelIdentifier,
      BigDecimal temperature,
      int maxTokens,
      String apiKey) {
    requireBaseUrlWithoutCredentials(baseUrl);
    String storedBaseUrl =
        repository.findById(id).map(LlmModel::getBaseUrl).orElseThrow(() -> notFound(id));
    requireAllowedAddress(baseUrl, storedBaseUrl);
    return transactions.execute(
        status ->
            replaceDetails(
                organizationId,
                actorUserId,
                id,
                displayName,
                baseUrl,
                modelIdentifier,
                temperature,
                maxTokens,
                apiKey));
  }

  private LlmModel replaceDetails(
      UUID organizationId,
      UUID actorUserId,
      UUID id,
      String displayName,
      String baseUrl,
      String modelIdentifier,
      BigDecimal temperature,
      int maxTokens,
      String apiKey) {
    LlmModel model = repository.findLockedById(id).orElseThrow(() -> notFound(id));
    Map<String, Object> before = auditState(model);
    String previousApiKeyCiphertext = model.getApiKeyCiphertext();
    requireKeyFollowsEndpoint(model.getBaseUrl(), baseUrl, apiKey, previousApiKeyCiphertext);
    String apiKeyCiphertext =
        apiKey == null
            ? previousApiKeyCiphertext
            : settingsEncryptor.encrypt(apiKey, LlmEncryptedColumns.CHAT_MODEL_KEY.row(id));
    model.replaceDetails(
        displayName, baseUrl, modelIdentifier, temperature, maxTokens, apiKeyCiphertext);
    repository.save(model);
    Map<String, Object> after = auditState(model);
    AuditSecretChange.put(after, "apiKey", previousApiKeyCiphertext, apiKeyCiphertext);
    recordChange(
        organizationId, actorUserId, AuditEventType.LLM_MODEL_CHANGED, model, before, after);
    if (model.isActive()) {
      eventPublisher.publishEvent(new ActiveChatModelChangedEvent());
    }
    return model;
  }

  /**
   * Records the tool capability of {@code id}, dated now. {@link ToolCapability#UNVERIFIED} clears
   * basis and run; others need a basis, with {@code measurementRun} required for {@code MEASURED}
   * and refused for {@code MANUAL}. {@code baseUrl} and {@code modelIdentifier} must equal the
   * stored values under row lock, else {@link ConflictException}.
   */
  @Transactional
  public LlmModel setToolCapability(
      UUID organizationId,
      UUID actorUserId,
      UUID id,
      String baseUrl,
      String modelIdentifier,
      ToolCapability capability,
      ToolCapabilityBasis basis,
      String measurementRun) {
    LlmModel model = repository.findLockedById(id).orElseThrow(() -> notFound(id));
    if (!model.getBaseUrl().equals(baseUrl)
        || !model.getModelIdentifier().equals(modelIdentifier)) {
      throw new ConflictException(STALE_COMBINATION_MESSAGE);
    }
    String run = measurementRun == null || measurementRun.isBlank() ? null : measurementRun.strip();
    requireConsistentStatement(capability, basis, run);
    Map<String, Object> before = auditState(model);
    if (capability == ToolCapability.UNVERIFIED) {
      model.resetToolCapability();
    } else {
      model.assessToolCapability(capability, basis, run, Instant.now(clock));
    }
    repository.save(model);
    recordChange(
        organizationId,
        actorUserId,
        AuditEventType.LLM_MODEL_CHANGED,
        model,
        before,
        auditState(model));
    return model;
  }

  private static void requireConsistentStatement(
      ToolCapability capability, ToolCapabilityBasis basis, String measurementRun) {
    if (capability == null) {
      throw new ValidationException("Bitte die Werkzeugfähigkeit angeben.");
    }
    if (capability == ToolCapability.UNVERIFIED) {
      if (basis != null || measurementRun != null) {
        throw new ValidationException(
            "Eine ungeprüfte Werkzeugfähigkeit hat keine Grundlage und keinen Messlauf.");
      }
      return;
    }
    if (basis == null) {
      throw new ValidationException(
          "Bitte die Grundlage der Angabe nennen: gemessen oder manuell gesetzt.");
    }
    if (basis == ToolCapabilityBasis.MEASURED && measurementRun == null) {
      throw new ValidationException("Eine gemessene Angabe braucht den Verweis auf den Messlauf.");
    }
    if (basis == ToolCapabilityBasis.MANUAL && measurementRun != null) {
      throw new ValidationException(
          "Eine manuell gesetzte Angabe hat keinen Messlauf; als gemessen eintragen oder den"
              + " Verweis weglassen.");
    }
  }

  /**
   * Deletes a model - rejected with 409 while it is the systemwide active one (the check and the
   * delete must be the same transaction, not a {@code getModel}/{@code deleteModel} pair the
   * controller composes itself, which left a TOCTOU window between "still active" and "gone" open
   * to a concurrent {@link #activateModel}/{@link #updateModel} call).
   */
  @Transactional
  public void deleteModel(UUID organizationId, UUID actorUserId, UUID id) {
    LlmModel model = repository.findById(id).orElseThrow(() -> notFound(id));
    if (model.isActive()) {
      throw new ConflictException(
          "Das aktive Chat-Modell kann nicht gelöscht werden. Aktivieren Sie zuerst ein anderes"
              + " Modell.");
    }
    Map<String, Object> before = auditState(model);
    repository.delete(model);
    auditEventRecorder.recordUserAction(
        AuditEvent.builder()
            .organizationId(organizationId)
            .actor(actorUserId)
            .type(AuditEventType.LLM_MODEL_DELETED)
            .object(AuditObjectType.SYSTEM_SETTING, model.getId(), objectLabel(model))
            .before(before)
            .outcome(AuditOutcome.SUCCESS)
            .build());
  }

  /**
   * Makes {@code id} the one active model, deactivating every active row; the deactivation is
   * flushed first because {@code ux_llm_models_single_active} is not deferrable. Publishes {@link
   * ActiveChatModelChangedEvent} (handled after commit) unless {@code id} was already active.
   */
  @Transactional
  public LlmModel activateModel(UUID organizationId, UUID actorUserId, UUID id) {
    LlmModel model = repository.findById(id).orElseThrow(() -> notFound(id));
    if (model.isActive()) {
      return model;
    }
    for (LlmModel currentlyActive : repository.findAllByActiveTrue()) {
      currentlyActive.deactivate();
      repository.saveAndFlush(currentlyActive);
      // The model that stops being active gets its own audit event, distinct from the
      // LLM_MODEL_ACTIVATED event of whatever model replaces it - otherwise "wann hörte Modell X
      // auf, aktiv zu sein" was only indirectly readable.
      recordChange(
          organizationId,
          actorUserId,
          AuditEventType.LLM_MODEL_DEACTIVATED,
          currentlyActive,
          Map.of("active", true),
          Map.of("active", false));
    }
    model.activate();
    repository.save(model);
    recordChange(
        organizationId,
        actorUserId,
        AuditEventType.LLM_MODEL_ACTIVATED,
        model,
        Map.of("active", false),
        Map.of("active", true));
    eventPublisher.publishEvent(new ActiveChatModelChangedEvent());
    return model;
  }

  /**
   * The chat model of an installation (ADR-0060, Entscheidung 10): created active in place of any
   * other, recorded under the system process {@code actorRef} because no account exists yet. {@code
   * apiKey} is the clear key, encrypted here for the new row, {@code null} without a key. Runs
   * inside the caller's transaction.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public LlmModel installActiveModel(
      UUID organizationId,
      String actorRef,
      String displayName,
      String baseUrl,
      String modelIdentifier,
      BigDecimal temperature,
      int maxTokens,
      String apiKey) {
    requireBaseUrlWithoutCredentials(baseUrl);
    for (LlmModel currentlyActive : repository.findAllByActiveTrue()) {
      currentlyActive.deactivate();
      repository.saveAndFlush(currentlyActive);
    }
    UUID id = UUID.randomUUID();
    LlmModel model =
        new LlmModel(
            id,
            displayName,
            baseUrl,
            modelIdentifier,
            temperature,
            maxTokens,
            settingsEncryptor.encrypt(apiKey, LlmEncryptedColumns.CHAT_MODEL_KEY.row(id)));
    model.activate();
    repository.save(model);
    auditEventRecorder.recordSystemProcessAction(
        AuditEvent.builder()
            .organizationId(organizationId)
            .actorRef(actorRef)
            .type(AuditEventType.LLM_MODEL_CREATED)
            .object(AuditObjectType.SYSTEM_SETTING, model.getId(), objectLabel(model))
            .after(auditState(model))
            .outcome(AuditOutcome.SUCCESS)
            .build());
    eventPublisher.publishEvent(new ActiveChatModelChangedEvent());
    return model;
  }

  private void recordChange(
      UUID organizationId,
      UUID actorUserId,
      AuditEventType eventType,
      LlmModel model,
      Map<String, Object> before,
      Map<String, Object> after) {
    auditEventRecorder.recordUserAction(
        AuditEvent.builder()
            .organizationId(organizationId)
            .actor(actorUserId)
            .type(eventType)
            .object(AuditObjectType.SYSTEM_SETTING, model.getId(), objectLabel(model))
            .before(before)
            .after(after)
            .outcome(AuditOutcome.SUCCESS)
            .build());
  }

  /**
   * Never the key itself - only whether one is set, mirroring the branding logo's own convention.
   */
  private Map<String, Object> auditState(LlmModel model) {
    // The audit event copies with Map.copyOf, which rejects null: no temperature, no key.
    Map<String, Object> state = new LinkedHashMap<>();
    state.put("displayName", model.getDisplayName());
    state.put("baseUrl", model.getBaseUrl());
    state.put("modelIdentifier", model.getModelIdentifier());
    if (model.getTemperature() != null) {
      state.put("temperature", model.getTemperature());
    }
    state.put("maxTokens", model.getMaxTokens());
    state.put("apiKeySet", model.getApiKeyCiphertext() != null);
    state.put("active", model.isActive());
    state.put("toolCapability", model.getToolCapability().name());
    if (model.getToolCapabilityBasis() != null) {
      state.put("toolCapabilityBasis", model.getToolCapabilityBasis().name());
      state.put("toolCapabilityAssessedAt", model.getToolCapabilityAssessedAt().toString());
    }
    if (model.getToolCapabilityMeasurementRun() != null) {
      state.put("toolCapabilityMeasurementRun", model.getToolCapabilityMeasurementRun());
    }
    return state;
  }

  /**
   * Rejected before the row is written: a stored base URL is reproduced verbatim by {@link
   * #auditState}, by every {@code LlmModelResponse} and thus on the administration page, none of
   * which may ever carry credentials.
   */
  private static void requireBaseUrlWithoutCredentials(String baseUrl) {
    if (ModelEndpointUri.containsCredentials(baseUrl)) {
      throw new ValidationException(ModelEndpointUri.CREDENTIALS_REJECTED_MESSAGE);
    }
  }

  /**
   * A stored key never follows the address to another endpoint ({@link
   * ModelEndpointRules#sameEndpoint}): with a changed endpoint the key must be entered again or
   * removed, as for the model roles in {@code ModelRoleAdministration}.
   */
  private static void requireKeyFollowsEndpoint(
      String storedBaseUrl, String baseUrl, String apiKey, String storedCiphertext) {
    if (apiKey == null
        && storedCiphertext != null
        && !ModelEndpointRules.sameEndpoint(storedBaseUrl, baseUrl)) {
      throw new ValidationException(KEY_DOES_NOT_FOLLOW_MESSAGE);
    }
  }

  /** Rejected before the transaction opens: the address check resolves names. */
  private void requireAllowedAddress(String baseUrl, String storedBaseUrl) {
    String blocked = modelAddresses.blockedReason(baseUrl, storedBaseUrl);
    if (blocked != null) {
      throw new ValidationException(blocked);
    }
  }

  private String objectLabel(LlmModel model) {
    return OBJECT_LABEL_PREFIX + ": " + model.getDisplayName();
  }

  private static NotFoundException notFound(UUID id) {
    return new NotFoundException("Kein Chat-Modell mit der ID " + id + " gefunden");
  }
}
