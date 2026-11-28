package io.opaa.format.stream.confluencestorage;

import java.util.Set;

/**
 * The rule per macro class (ADR-0023), each tested in {@code ConfluenceStorageFormatTest}: content the
 * author typed into the page (note, panel, expand, code) stays; view-time content from elsewhere does
 * not. An unknown macro is static: only its rich-text body counts.
 */
final class ConfluenceMacroRules {

  enum Rule {
    /** Rendered at view time from elsewhere - nothing of the macro is page content. */
    DROP,
    /** The macro's title parameter is its visible text, inline (a status lozenge). */
    INLINE_TITLE,
    /** The plain-text body is kept with its line breaks (code, noformat). */
    VERBATIM,
    /** The title parameter (if any) and the rich-text body are page content; parameters are not. */
    KEEP_BODY
  }

  /**
   * Navigation aids and dynamic reports: tables of contents, child and sibling lists, label
   * reports, recently updated, search boxes, template buttons, attachment lists and galleries (the
   * attachments themselves are indexed as documents of their own), task and page-property reports,
   * charts, calendars, profiles and user lists, embedded web content, and everything that copies
   * data from another system (Jira, SQL, RSS).
   */
  private static final Set<String> DYNAMIC =
      Set.of(
          "toc",
          "toc-zone",
          "children",
          "pagetree",
          "pagetreesearch",
          "recently-updated",
          "recently-updated-dashboard",
          "contentbylabel",
          "contentbyuser",
          "listlabels",
          "popular-labels",
          "related-labels",
          "labels-list",
          "livesearch",
          "create-from-template",
          "attachments",
          "gallery",
          "viewfile",
          "view-file",
          "tasks-report-macro",
          "tasks-report",
          "detailssummary",
          "page-properties-report",
          "chart",
          "calendar",
          "roadmap",
          "blog-posts",
          "index",
          "spaces",
          "spacedetails",
          "favpages",
          "profile",
          "profile-picture",
          "userlister",
          "contributors",
          "contributors-summary",
          "change-history",
          "widget",
          "iframe",
          "html",
          "html-include",
          "rss",
          "jira",
          "jiraissues",
          "jirachart",
          "jiraroadmap",
          "sql",
          "sql-query",
          "include",
          "excerpt-include",
          "multiexcerpt-include",
          "loremipsum",
          "recently-used-labels",
          "navmap",
          "network",
          "space-attachments",
          "team-calendar",
          "cheese");

  private static final Set<String> VERBATIM = Set.of("code", "noformat");

  private static final Set<String> INLINE_TITLE = Set.of("status", "lozenge");

  private ConfluenceMacroRules() {}

  static Rule ruleFor(String macroName) {
    if (DYNAMIC.contains(macroName)) {
      return Rule.DROP;
    }
    if (VERBATIM.contains(macroName)) {
      return Rule.VERBATIM;
    }
    if (INLINE_TITLE.contains(macroName)) {
      return Rule.INLINE_TITLE;
    }
    return Rule.KEEP_BODY;
  }
}
