/**
 * Channel settings of the external access (ADR-0035): switch (default off, also the emergency
 * stop), token lifetime ceiling, quota, networks and instructions text. {@link
 * io.opaa.externalaccess.ExternalAccessSettingsService} is the single entry point; {@link
 * io.opaa.externalaccess.ExternalAccessNetworkPolicy} decides network membership. {@code
 * SYSTEM_ADMIN} only.
 */
package io.opaa.externalaccess;
