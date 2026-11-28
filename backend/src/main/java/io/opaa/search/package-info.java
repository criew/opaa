/**
 * The reading path without generation (ADR-0035): {@link io.opaa.search.SearchService} returns
 * passages, {@link io.opaa.search.PassageFetchService} the text behind one. Both go through {@code
 * io.opaa.retrieval.KnowledgeRetrieval}, the one rights-checking way to the data; the scope comes
 * from {@link io.opaa.search.SearchScopeSource}.
 */
package io.opaa.search;
