package io.opaa.group;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Which groups are the scope of a diagnostic impersonation grant (ADR-0016); implemented by {@code
 * io.opaa.diagnosticaccess}. Such grants cascade with their group without the required revocation
 * event, so a group carrying one is not "without effect".
 */
public interface GroupScopeUsageDirectory {

  /**
   * One entry per authorisation that still confers something and names one of {@code groupIds} as
   * its scope - so the caller learns both which groups are affected and how many authorisations are
   * at stake. A revoked authorisation already carries its revocation event and one whose window has
   * run out confers nothing, so neither counts.
   */
  List<UUID> scopeGroupsOfUnspentAuthorizations(Collection<UUID> groupIds);
}
