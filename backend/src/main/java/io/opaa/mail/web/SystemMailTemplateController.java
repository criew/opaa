package io.opaa.mail.web;

import io.opaa.api.dto.MailSendResultResponse;
import io.opaa.api.dto.MailTemplatePreviewRequest;
import io.opaa.api.dto.MailTemplatePreviewResponse;
import io.opaa.api.dto.MailTemplateResponse;
import io.opaa.api.dto.MailTemplateSummaryResponse;
import io.opaa.api.dto.MailTemplateUpdateRequest;
import io.opaa.auth.Caller;
import io.opaa.auth.CurrentUser;
import io.opaa.auth.RequiresRecentLogin;
import io.opaa.common.NotFoundException;
import io.opaa.mail.MailTemplateDraft;
import io.opaa.mail.MailTemplateKey;
import io.opaa.mail.MailTemplateService;
import io.opaa.mail.MailTestService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The wording of the mails this installation sends (ADR-0033 Entscheidung 10), {@code SYSTEM_ADMIN}
 * only. The registry is closed: only override ({@code PUT}) and reset ({@code DELETE}) of a key
 * {@link MailTemplateKey} declares.
 */
@RestController
@RequestMapping("/api/v1/system/mail-templates")
public class SystemMailTemplateController {

  private final MailTemplateService templateService;
  private final MailTestService mailTestService;

  public SystemMailTemplateController(
      MailTemplateService templateService, MailTestService mailTestService) {
    this.templateService = templateService;
    this.mailTestService = mailTestService;
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @GetMapping
  public List<MailTemplateSummaryResponse> listMailTemplates() {
    return templateService.list(MailTemplateService.DEFAULT_LOCALE).stream()
        .map(MailResponseMapper::toSummary)
        .toList();
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @GetMapping("/{templateKey}")
  public MailTemplateResponse getMailTemplate(@PathVariable String templateKey) {
    return MailResponseMapper.toResponse(
        templateService.get(resolve(templateKey), MailTemplateService.DEFAULT_LOCALE));
  }

  /** Demands a recent sign-in: a template decides where the link of a reset mail points. */
  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @RequiresRecentLogin
  @PutMapping("/{templateKey}")
  public MailTemplateResponse updateMailTemplate(
      @PathVariable String templateKey,
      @Valid @RequestBody MailTemplateUpdateRequest request,
      @Caller CurrentUser caller) {
    return MailResponseMapper.toResponse(
        templateService.update(
            caller.organizationId(),
            caller.id(),
            resolve(templateKey),
            MailTemplateService.DEFAULT_LOCALE,
            request.getSubject(),
            request.getBodyPlain(),
            request.getBodyHtml()));
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @DeleteMapping("/{templateKey}")
  public MailTemplateResponse resetMailTemplate(
      @PathVariable String templateKey, @Caller CurrentUser caller) {
    return MailResponseMapper.toResponse(
        templateService.reset(
            caller.organizationId(),
            caller.id(),
            resolve(templateKey),
            MailTemplateService.DEFAULT_LOCALE));
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @PostMapping("/{templateKey}/preview")
  public MailTemplatePreviewResponse previewMailTemplate(
      @PathVariable String templateKey, @Valid @RequestBody MailTemplatePreviewRequest request) {
    return MailResponseMapper.toResponse(
        templateService.preview(
            resolve(templateKey),
            MailTemplateService.DEFAULT_LOCALE,
            new MailTemplateDraft(
                request.getSubject(), request.getBodyPlain(), request.getBodyHtml()),
            request.getVariables()));
  }

  @PreAuthorize("hasRole('SYSTEM_ADMIN')")
  @PostMapping("/{templateKey}/test")
  public MailSendResultResponse sendMailTemplateTest(
      @PathVariable String templateKey, @Caller CurrentUser caller) {
    return MailResponseMapper.toResponse(
        mailTestService.sendTemplateTest(
            caller.organizationId(),
            caller.id(),
            resolve(templateKey),
            caller.email(),
            caller.displayName()));
  }

  private static MailTemplateKey resolve(String templateKey) {
    return MailTemplateKey.fromKey(templateKey)
        .orElseThrow(() -> new NotFoundException("Unbekannte E-Mail-Vorlage: " + templateKey));
  }
}
