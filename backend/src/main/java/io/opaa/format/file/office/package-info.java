/**
 * DOCX/PPTX (POI) and ODT/ODP (hardened SAX via {@link io.opaa.format.file.office.OdfPackage}, reused
 * by ODS) with the same cut. Header/footer and master text becomes one deduplicated leading chunk via
 * {@link io.opaa.format.shared.RepeatingHeaderChunk}.
 */
package io.opaa.format.file.office;
