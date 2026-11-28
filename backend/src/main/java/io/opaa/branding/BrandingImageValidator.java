package io.opaa.branding;

import io.opaa.common.FatalErrors;
import io.opaa.common.PayloadTooLargeException;
import io.opaa.common.ValidationException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.Set;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.apache.tika.Tika;
import org.springframework.stereotype.Component;

/**
 * Validates an uploaded branding image before it is stored; ceilings come from {@link
 * BrandingImageKind}. Only PNG and JPEG are accepted, both with an {@link ImageIO} reader so {@link
 * #requireSaneDimensions} can run; SVG is rejected, never sanitised, as it can carry script. The
 * type is detected from the bytes (Tika), never taken from the declared {@code Content-Type}, and
 * the detected type is what is stored and served.
 */
@Component
public class BrandingImageValidator {

  public static final String PNG_MIME_TYPE = "image/png";
  public static final String JPEG_MIME_TYPE = "image/jpeg";

  private static final Set<String> ACCEPTED_MIME_TYPES = Set.of(PNG_MIME_TYPE, JPEG_MIME_TYPE);

  // A single shared instance - Tika's facade is thread-safe and building one per upload would only
  // repeat its detector initialisation (same reasoning as LibraryDocumentService's own field).
  private final Tika tika = new Tika();

  /**
   * Validates {@code content} against the rules of {@code kind} and returns what should be stored
   * for it. Throws {@link PayloadTooLargeException} (413, "too large") or {@link
   * ValidationException} (400, everything else) with a German-language message for every rejection,
   * so a caller does not have to translate anything.
   */
  public ValidatedImage validate(BrandingImageKind kind, byte[] content) {
    if (content == null || content.length == 0) {
      throw new ValidationException(kind.label() + " ist leer");
    }
    requireAcceptableSize(kind, content.length);

    String detectedMimeType = detectMimeType(kind, content);
    if (!ACCEPTED_MIME_TYPES.contains(detectedMimeType)) {
      throw new ValidationException(
          kind.label()
              + " muss eine PNG- oder JPEG-Datei sein; SVG wird bewusst nicht angenommen, weil eine"
              + " SVG-Datei Skripte enthalten kann");
    }

    requireSaneDimensions(kind, content, detectedMimeType);

    return new ValidatedImage(content, detectedMimeType, version(content));
  }

  /**
   * The size rule alone, for a declared size before reading anything into memory (the multipart
   * limit is 50 MiB). {@link #validate} applies it again to the actual bytes.
   */
  public void requireAcceptableSize(BrandingImageKind kind, long sizeBytes) {
    if (sizeBytes > kind.maxSizeBytes()) {
      throw new PayloadTooLargeException(
          kind.label() + " darf höchstens " + (kind.maxSizeBytes() / 1024) + " KiB groß sein");
    }
  }

  private String detectMimeType(BrandingImageKind kind, byte[] content) {
    try (InputStream contentStream = new ByteArrayInputStream(content)) {
      return tika.detect(contentStream);
    } catch (IOException e) {
      // Unreachable for a ByteArrayInputStream, but IOException is checked and swallowing it
      // silently would turn a genuine detection failure into "accepted".
      throw new ValidationException(kind.label() + " konnte nicht auf sein Format geprüft werden");
    } catch (NoClassDefFoundError e) {
      // an archive entry needing a codec the deployment does not ship: unidentified content
      FatalErrors.rethrowIfFatal(e);
      return "application/octet-stream";
    }
  }

  /**
   * Reads width and height from the image header without decoding the image - {@link
   * ImageReader#getWidth}/{@link ImageReader#getHeight} parse the header alone, unlike {@code
   * ImageIO.read}, which would allocate the full raster of exactly the oversized image this check
   * exists to reject.
   */
  private void requireSaneDimensions(BrandingImageKind kind, byte[] content, String mimeType) {
    try (ImageInputStream imageStream =
        ImageIO.createImageInputStream(new ByteArrayInputStream(content))) {
      Iterator<ImageReader> readers = ImageIO.getImageReadersByMIMEType(mimeType);
      if (!readers.hasNext()) {
        // Only reachable if the accepted-type set and the JRE's readers ever drift apart; failing
        // closed here is what keeps that drift from silently disabling this check.
        throw new ValidationException(kind.label() + " konnte nicht als Bild gelesen werden");
      }
      ImageReader reader = readers.next();
      try {
        reader.setInput(imageStream);
        int width = reader.getWidth(0);
        int height = reader.getHeight(0);
        if (width > kind.maxEdgePixels() || height > kind.maxEdgePixels()) {
          throw new ValidationException(
              kind.label()
                  + " darf höchstens "
                  + kind.maxEdgePixels()
                  + " × "
                  + kind.maxEdgePixels()
                  + " Bildpunkte groß sein, war aber "
                  + width
                  + " × "
                  + height);
        }
      } finally {
        reader.dispose();
      }
    } catch (IOException e) {
      throw new ValidationException(kind.label() + " konnte nicht als Bild gelesen werden");
    }
  }

  /**
   * A short, content-derived version - the first 16 hex characters of the content's SHA-256. Used
   * both as the cache-busting query parameter in the image URLs and as the {@code ETag} the
   * image-serving endpoints return, so both change exactly when the bytes do. Truncated because
   * this identifies a version, it does not authenticate one.
   */
  private String version(byte[] content) {
    try {
      byte[] digest = MessageDigest.getInstance("SHA-256").digest(content);
      return HexFormat.of().formatHex(digest).substring(0, 16);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException("SHA-256 is required to be available on every JRE", e);
    }
  }

  /** An accepted image: the bytes, the type detected in them, and their content-derived version. */
  public record ValidatedImage(byte[] content, String contentType, String version) {}
}
