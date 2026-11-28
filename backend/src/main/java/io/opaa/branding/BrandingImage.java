package io.opaa.branding;

/**
 * One configured branding image's bytes and its served media type; loaded only by the serving
 * endpoints of {@code BrandingController}.
 *
 * @param contentType the media type {@link BrandingImageValidator} detected in the bytes at upload,
 *     never an uploader-supplied header
 * @param version short, content-derived version, also used as the response's {@code ETag}
 */
public record BrandingImage(byte[] content, String contentType, String version) {}
