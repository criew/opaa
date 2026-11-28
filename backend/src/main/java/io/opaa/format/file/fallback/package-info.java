/**
 * The Tika fallback format: handles every admitted document no other format claimed, so a new
 * format must never change its output for unclaimed formats; admits {@code .txt} and {@code .doc}
 * itself. {@link io.opaa.format.file.fallback.TikaFallbackFormat#ID} points at {@link
 * io.opaa.format.ChunkFormatMetadata#LEGACY_PIPELINE_ID}.
 */
package io.opaa.format.file.fallback;
