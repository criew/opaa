package io.opaa.diagnosticaccess;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes one protocol entry outside the caller's transaction ({@code Propagation.NOT_SUPPORTED}, as
 * {@code AuditEventRecorder#recordAuditLogAccess}): the entry commits at once and survives a
 * rollback of the caller (Leitplanke (f)); a failing write surfaces at the call.
 */
@Service
class DiagnosticContextLogWriter {

  private final DiagnosticContextLogRepository logRepository;

  DiagnosticContextLogWriter(DiagnosticContextLogRepository logRepository) {
    this.logRepository = logRepository;
  }

  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  DiagnosticContextLogEntry record(DiagnosticContextLogEntry entry) {
    return logRepository.save(entry);
  }
}
