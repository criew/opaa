/**
 * Operator branding as configuration (docs/design/guidelines.md#7): product name, claim, images and
 * accent colour, effective without a redeployment. {@link io.opaa.branding.BrandingSettingsService}
 * is the single entry point; {@link io.opaa.branding.BrandingImageValidator} keeps uploads from
 * becoming an execution vector. {@code BrandingController} serves reads, {@code
 * SystemBrandingController} writes for {@code SystemRole.SYSTEM_ADMIN} only.
 */
package io.opaa.branding;
