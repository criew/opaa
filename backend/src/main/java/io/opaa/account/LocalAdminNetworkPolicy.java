package io.opaa.account;

import io.opaa.api.types.SystemRole;
import io.opaa.common.NumericAddress;
import java.util.List;
import org.springframework.security.web.util.matcher.IpAddressMatcher;
import org.springframework.stereotype.Component;

/**
 * The network restriction of local system administrators (ADR-0033, Entscheidung 9): with {@code
 * OPAA_LOCAL_ADMIN_ALLOWED_CIDRS} set, a local {@code SYSTEM_ADMIN} signs in only from those
 * networks; regular accounts are never restricted. Fails closed: a missing or non-numeric client
 * address is refused before {@link IpAddressMatcher}, which would resolve host names via DNS. The
 * list is validated when {@link LocalAuthProperties} binds, so a typo stops the start.
 */
@Component
public class LocalAdminNetworkPolicy {

  private final List<IpAddressMatcher> allowed;

  public LocalAdminNetworkPolicy(LocalAuthProperties properties) {
    this.allowed = properties.adminAllowedCidrs().stream().map(IpAddressMatcher::new).toList();
  }

  /** Whether any network is configured at all. */
  public boolean isRestricted() {
    return !allowed.isEmpty();
  }

  /**
   * Whether a session of an account with {@code role} may go on from {@code clientAddress} - the
   * rule of the sign-in, applied to the renewal and to every request too.
   */
  public boolean permitsSessionOf(SystemRole role, String clientAddress) {
    return role != SystemRole.SYSTEM_ADMIN || permitsAdminSignIn(clientAddress);
  }

  public boolean permitsAdminSignIn(String clientAddress) {
    if (!isRestricted()) {
      return true;
    }
    if (clientAddress == null || !isNumericAddress(clientAddress.trim())) {
      return false;
    }
    try {
      return allowed.stream().anyMatch(matcher -> matcher.matches(clientAddress.trim()));
    } catch (IllegalArgumentException unparseable) {
      return false;
    }
  }

  /**
   * A dotted-quad IPv4 or a colon-separated IPv6 literal - never anything DNS could resolve. A zone
   * id stays permitted here because the matcher parses a scoped literal; it is cut off before the
   * shared check, which rejects zones for header-derived addresses.
   */
  static boolean isNumericAddress(String address) {
    if (address == null) {
      return false;
    }
    int zone = address.indexOf('%');
    return NumericAddress.isNumeric(zone < 0 ? address : address.substring(0, zone));
  }
}
