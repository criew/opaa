package io.opaa.indexing.job;

import java.time.Duration;

/**
 * A run's own bound is reached (request budget or {@code 429} wait time). {@code
 * IndexingRunTemplate} ends the run as incomplete; unchecked so it passes per-item catches, or via
 * {@link RunEndingFailures#rethrow}. {@link #getMessage()} is the German head of the protocol note.
 */
public final class RequestBudgetExhaustedException extends RuntimeException {

  private final String insufficiencyPrefix;

  private RequestBudgetExhaustedException(String message, String insufficiencyPrefix) {
    super(message);
    this.insufficiencyPrefix = insufficiencyPrefix;
  }

  /** The run sent {@code budget} requests. */
  public static RequestBudgetExhaustedException requests(int budget) {
    return new RequestBudgetExhaustedException(
        "Anfragebudget von " + budget + " Anfragen erschöpft",
        "Das Anfragebudget von " + budget + " Anfragen reicht für diese Bibliothek nicht aus: ");
  }

  /** The run's waits on throttled answers would exceed {@code cap} in total. */
  public static RequestBudgetExhaustedException throttleWait(Duration cap) {
    String bound = german(cap);
    return new RequestBudgetExhaustedException(
        "Deckel der 429-Wartezeit von " + bound + " je Lauf erreicht",
        "Der Deckel der 429-Wartezeit von " + bound + " reicht für diese Bibliothek nicht aus: ");
  }

  /** Whole minutes as minutes, anything else as seconds - singular for one. */
  private static String german(Duration duration) {
    long seconds = duration.toSeconds();
    if (seconds >= 60 && seconds % 60 == 0) {
      long minutes = seconds / 60;
      return minutes == 1 ? "1 Minute" : minutes + " Minuten";
    }
    return seconds == 1 ? "1 Sekunde" : seconds + " Sekunden";
  }

  /**
   * The German {@code ERROR} note for a run that stored nothing before its bound was reached -
   * {@code advice} says what to change ("Budget anheben oder die Space-Auswahl aufteilen.").
   */
  public String insufficiencyNote(String advice) {
    return insufficiencyPrefix + advice;
  }
}
