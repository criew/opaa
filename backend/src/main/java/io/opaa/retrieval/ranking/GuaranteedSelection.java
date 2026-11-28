package io.opaa.retrieval.ranking;

import java.util.List;
import java.util.function.Predicate;

/**
 * Selection with guaranteed top candidates ({@code opaa.query.fusion.guaranteed-per-list}): all
 * guaranteed ones (earliest first if they alone exceed the budget), then the rest in order, capped at
 * the budget and keeping the given order. Identity on the list head when the guarantee is off.
 */
final class GuaranteedSelection {

  private GuaranteedSelection() {}

  /** Which positions of {@code ordered} the selection takes, as a mask over the list. */
  static <T> boolean[] select(List<T> ordered, Predicate<T> guaranteed, int budget) {
    boolean[] taken = new boolean[ordered.size()];
    int guaranteedCount = 0;
    for (T candidate : ordered) {
      if (guaranteed.test(candidate)) {
        guaranteedCount++;
      }
    }
    int guaranteedPlaces = Math.min(guaranteedCount, budget);
    int freePlaces = budget - guaranteedPlaces;
    for (int i = 0; i < ordered.size(); i++) {
      if (guaranteed.test(ordered.get(i))) {
        if (guaranteedPlaces > 0) {
          taken[i] = true;
          guaranteedPlaces--;
        }
      } else if (freePlaces > 0) {
        taken[i] = true;
        freePlaces--;
      }
    }
    return taken;
  }
}
