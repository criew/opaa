package io.opaa.permission;

import java.util.Objects;
import java.util.regex.Pattern;

/**
 * The kind of asset an {@link AssetGrant} refers to, as stored in {@code asset_grants.asset_type}
 * (ADR-0036, Entscheidung 12). Not an enum: the owning package declares its constant ({@code
 * KnowledgeLibrary#ASSET_TYPE}), so a new type needs no change here.
 *
 * @param value upper case, digits and underscores, at most 30 characters (the column width).
 */
public record AssetType(String value) {

  private static final int MAX_LENGTH = 30;
  private static final Pattern ALLOWED = Pattern.compile("[A-Z][A-Z0-9_]*");

  public AssetType {
    Objects.requireNonNull(value, "value must not be null");
    if (value.length() > MAX_LENGTH || !ALLOWED.matcher(value).matches()) {
      throw new IllegalArgumentException(
          "asset type must match "
              + ALLOWED.pattern()
              + " and be at most "
              + MAX_LENGTH
              + " chars");
    }
  }

  public static AssetType of(String value) {
    return new AssetType(value);
  }

  @Override
  public String toString() {
    return value;
  }
}
