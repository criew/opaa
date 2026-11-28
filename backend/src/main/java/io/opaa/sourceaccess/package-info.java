/**
 * Access to externally configured document sources: HTTP clients, redirect following, Basic
 * credentials, bounded downloads, SSRF target-address validation, politeness delay ({@link
 * io.opaa.sourceaccess.RequestPoliteness}) and {@link io.opaa.sourceaccess.SourceRequestPolicy}.
 * Every caller fetching a source-configured URL goes through here. Depends on neither {@code
 * io.opaa.library} nor {@code io.opaa.api}.
 */
package io.opaa.sourceaccess;
