/**
 * File formats, one subpackage each, admitted via {@link
 * io.opaa.format.DocumentFormat#admittedFormats()} and routed by detected content, never by name
 * alone; they never know the source. {@code fallback} takes everything unclaimed and admits {@code
 * .txt} and {@code .doc}.
 */
package io.opaa.format.file;
