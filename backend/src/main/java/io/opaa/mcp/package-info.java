/**
 * The MCP server of the external-access channel (ADR-0035): stateless Streamable HTTP, one path,
 * tools {@code search}, {@code fetch} and {@code list_libraries}. A translation layer onto {@code
 * io.opaa.search} without index, permission logic or {@code vector_store} access ({@code
 * McpDependencyStructureTest}). No session: switch, token and view are evaluated per call.
 */
package io.opaa.mcp;
