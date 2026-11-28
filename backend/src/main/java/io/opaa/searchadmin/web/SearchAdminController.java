package io.opaa.searchadmin.web;

import io.opaa.api.dto.ChunkInspectionResponse;
import io.opaa.api.dto.DocumentChunksResponse;
import io.opaa.api.dto.SearchDiagnosisContextResponse;
import io.opaa.api.dto.SearchDiagnosisRequest;
import io.opaa.api.dto.SearchDiagnosisResponse;
import io.opaa.api.dto.SearchStatusResponse;
import io.opaa.auth.Caller;
import io.opaa.auth.CurrentUser;
import io.opaa.common.NotFoundException;
import io.opaa.common.ValidationException;
import io.opaa.indexing.web.IndexingAdminController;
import io.opaa.llm.web.LlmModelController;
import io.opaa.metadata.web.MetadataFilterMapper;
import io.opaa.search.ChunkInspectionService;
import io.opaa.searchadmin.DiagnosisQuery;
import io.opaa.searchadmin.SearchDiagnosisService;
import io.opaa.searchadmin.SearchStatusService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Suche &amp; Indexierung", {@code SYSTEM_ADMIN} only, scoped to the caller's organization.
 * Changes no setting; the diagnosis is a {@code POST} only to keep the question out of the URL, and
 * a person run's protocol entry is {@code ForeignDiagnosticContextService}'s. Chunk endpoints show
 * text and metadata, answer foreign ids with 404 and additionally require read access to the
 * library (403).
 */
@RestController
@RequestMapping("/api/v1/admin/search")
public class SearchAdminController {

  private final SearchStatusService searchStatusService;
  private final SearchDiagnosisService searchDiagnosisService;
  private final ChunkInspectionService chunkInspectionService;

  public SearchAdminController(
      SearchStatusService searchStatusService,
      SearchDiagnosisService searchDiagnosisService,
      ChunkInspectionService chunkInspectionService) {
    this.searchStatusService = searchStatusService;
    this.searchDiagnosisService = searchDiagnosisService;
    this.chunkInspectionService = chunkInspectionService;
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @GetMapping("/status")
  public SearchStatusResponse getSearchStatus(@Caller CurrentUser caller) {
    return SearchAdminResponseMapper.toStatusResponse(
        searchStatusService.statusForOrganization(caller.organizationId()));
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @GetMapping("/diagnosis-context")
  public SearchDiagnosisContextResponse getDiagnosisContext(@Caller CurrentUser caller) {
    return SearchAdminResponseMapper.toDiagnosisContextResponse(
        searchDiagnosisService.diagnosisContext(caller));
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @PostMapping("/diagnosis")
  public SearchDiagnosisResponse runDiagnosis(
      @Valid @RequestBody SearchDiagnosisRequest request, @Caller CurrentUser caller) {
    if (request.getQuestion() == null || request.getQuestion().isBlank()) {
      throw new ValidationException("Die Testfrage darf nicht leer sein.");
    }
    return SearchAdminResponseMapper.toDiagnosisResponse(
        searchDiagnosisService.diagnose(
            caller,
            new DiagnosisQuery(
                request.getQuestion().trim(),
                request.getContextType(),
                request.getPermissionProfileId(),
                request.getSpaceId(),
                request.getTargetUserId(),
                request.getJustification(),
                request.getTrackedDocumentId(),
                MetadataFilterMapper.toDomain(request.getMetadataFilter()))));
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @GetMapping("/chunks/{chunkId}")
  public ChunkInspectionResponse getChunk(
      @PathVariable String chunkId, @Caller CurrentUser caller) {
    return chunkInspectionService
        .inspectChunk(caller, chunkId)
        .map(SearchAdminResponseMapper::toChunkResponse)
        .orElseThrow(() -> new NotFoundException("Der Chunk wurde nicht gefunden."));
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @GetMapping("/documents/{documentId}/chunks")
  public DocumentChunksResponse listDocumentChunks(
      @PathVariable UUID documentId, @Caller CurrentUser caller) {
    return SearchAdminResponseMapper.toDocumentChunksResponse(
        chunkInspectionService.inspectDocumentChunks(caller, documentId));
  }
}
