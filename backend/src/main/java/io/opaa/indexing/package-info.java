/**
 * Document indexing; the work lives in the subpackages, parsing per format in {@link
 * io.opaa.format}. Core subpackages depend in one direction, lowest first: {@code chunk} and {@code
 * job}, {@code attachment}, {@code document}, {@code spi}, {@code credentials}, {@code registry},
 * {@code run}, {@code maintenance}, {@code filesync}. A subpackage never refers to this package; it
 * declares what it needs of a property as an interface the property record implements. Connectors
 * wire themselves.
 */
package io.opaa.indexing;
