package io.opaa.indexing.source.s3;

import io.opaa.indexing.spi.SourceGlob;
import java.util.List;

/**
 * Include and exclude globs on an object key (ADR-0027, Entscheidung 1), as {@link SourceGlob}s on
 * the {@code /}-split key. A key outside the patterns is not part of the stock, so narrowing them
 * removes what they no longer admit.
 */
public final class S3KeyPatterns {

  private final List<SourceGlob> include;
  private final List<SourceGlob> exclude;

  private S3KeyPatterns(List<SourceGlob> include, List<SourceGlob> exclude) {
    this.include = include;
    this.exclude = exclude;
  }

  public static S3KeyPatterns of(S3SourceSettings settings) {
    return new S3KeyPatterns(
        compile(settings.includePatterns()), compile(settings.excludePatterns()));
  }

  private static List<SourceGlob> compile(List<String> patterns) {
    return patterns.stream().map(SourceGlob::compile).toList();
  }

  public boolean admits(String key) {
    if (include.isEmpty() && exclude.isEmpty()) {
      return true;
    }
    List<String> levels = List.of(key.split("/", -1));
    if (!include.isEmpty() && include.stream().noneMatch(glob -> glob.matches(levels, false))) {
      return false;
    }
    return exclude.stream().noneMatch(glob -> glob.matches(levels, false));
  }
}
