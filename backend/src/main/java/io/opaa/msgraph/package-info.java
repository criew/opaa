/**
 * Microsoft Graph client shared by the Graph-based connectors ({@link
 * io.opaa.msgraph.GraphClient}). Every request goes through {@code io.opaa.sourceaccess}; token,
 * request budget and meter come from the caller, so the package knows neither indexing nor how a
 * token is obtained.
 */
package io.opaa.msgraph;
