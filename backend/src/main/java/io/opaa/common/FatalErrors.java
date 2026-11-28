package io.opaa.common;

/**
 * Which {@link Error}s must be passed on rather than booked as the failure of one unit of work: any
 * {@link VirtualMachineError} except {@link StackOverflowError}, and {@link LinkageError}. A {@link
 * StackOverflowError} and the {@link #isMissingOptionalCodec missing class of an optional codec}
 * belong to the one input.
 */
public final class FatalErrors {

  /** zstd-jni, which commons-compress loads only for an entry that declares zstd compression. */
  private static final String ZSTD_CODEC_PACKAGE = "com/github/luben/zstd/";

  private FatalErrors() {}

  public static boolean isFatal(Throwable thrown) {
    return isProcessFatal(thrown)
        || (thrown instanceof LinkageError && !isMissingOptionalCodec(thrown));
  }

  /**
   * Whether {@code thrown} reports the class of a codec the deployment deliberately does not ship
   * (zstd-jni, a native library): a library loads it only when one input asks for that codec, such
   * as a ZIP entry with compression method 93, so the error is caused by that input alone.
   */
  public static boolean isMissingOptionalCodec(Throwable thrown) {
    return thrown instanceof NoClassDefFoundError
        && thrown.getMessage() != null
        && thrown.getMessage().replace('.', '/').startsWith(ZSTD_CODEC_PACKAGE);
  }

  /**
   * Whether {@code thrown} leaves the process untrustworthy, so that not even the unit's own state
   * may be written any more; a {@link LinkageError} is fatal but still lets that state be written.
   */
  public static boolean isProcessFatal(Throwable thrown) {
    return thrown instanceof VirtualMachineError && !(thrown instanceof StackOverflowError);
  }

  /** Rethrows {@code thrown} when it {@link #isFatal is fatal}; returns otherwise. */
  public static void rethrowIfFatal(Throwable thrown) {
    if (isFatal(thrown)) {
      throw (Error) thrown;
    }
  }

  /**
   * Rethrows {@code thrown} when it {@link #isProcessFatal is process-fatal}; returns otherwise.
   */
  public static void rethrowIfProcessFatal(Throwable thrown) {
    if (isProcessFatal(thrown)) {
      throw (Error) thrown;
    }
  }
}
