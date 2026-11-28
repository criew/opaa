package io.opaa.security;

import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * The one {@link PasswordEncoder} of local accounts (ADR-0033, Entscheidung 9): BCrypt cost {@value
 * #BCRYPT_COST} behind a {@link DelegatingPasswordEncoder} ({@code {bcrypt}} prefix, re-hash via
 * {@link PasswordEncoder#upgradeEncoding}). Compare only through {@link PasswordEncoder#matches}.
 * BCrypt processes at most 72 bytes; the password policy makes that visible.
 */
@Configuration
public class PasswordEncoderConfiguration {

  static final String BCRYPT_ID = "bcrypt";
  static final int BCRYPT_COST = 12;

  @Bean
  public PasswordEncoder passwordEncoder() {
    Map<String, PasswordEncoder> encoders =
        Map.of(BCRYPT_ID, new BCryptPasswordEncoder(BCRYPT_COST));
    return new DelegatingPasswordEncoder(BCRYPT_ID, encoders);
  }
}
