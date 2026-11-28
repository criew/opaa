package io.opaa.search;

import io.opaa.chat.SearchedLibraryRef;
import java.util.List;

/**
 * One search without generation: the hits, best first, and the libraries actually searched. No
 * answer field; the calling tool generates with its own model.
 */
public record SearchOutcome(List<SearchHit> hits, List<SearchedLibraryRef> searchedLibraries) {}
