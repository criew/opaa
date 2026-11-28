/**
 * Export and import of the installation's settings (ADR-0060, Entscheidung 12). Each setting
 * belongs to one {@link io.opaa.settings.SettingsSection} bean in its owning module; import goes
 * through each section's regular write path, so validation and audit are the administration's.
 */
package io.opaa.settings;
