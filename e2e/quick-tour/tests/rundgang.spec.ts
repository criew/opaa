import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import {
  acceptConfirmDialogs,
  bootstrapAdmin,
  configureSmtp,
  createActiveAccount,
  enableLocalAccounts,
  signInSuccessfully,
  uniqueAddress,
} from "../../fixtures/localAuth";
import { expectNoSeriousA11yViolations } from "../../fixtures/a11y";

/**
 * The quick tour for new users against a stack with the tour switched on: the hint "Neu hier?" on
 * the first visit, its answer kept per account across browsers, and the tour from the profile
 * menu. The stack is the local-auth one, so "the same account in a second browser" is a real
 * second sign-in, not a second tab of one session.
 *
 * Serial on purpose: the first test answers the bootstrap administrator's hint, the second relies
 * on that, and the marker cannot be set back.
 */
test.describe.configure({ mode: "serial" });

const MARKER_PATH = "/api/v1/me/quick-tour-hint";
const TIPS_PATH = "/api/v1/me/tips";
const TIPS_SEEN_PATH = "/api/v1/me/tips/seen";

function hint(page: Page) {
  return page.getByRole("dialog", { name: "Neu hier?" });
}

function chatInput(page: Page) {
  return page.getByRole("textbox", { name: "Nachricht eingeben" });
}

/** The card of the running tour; its accessible name is the title of the current station. */
function tourCard(page: Page, title?: string) {
  return title
    ? page.getByRole("dialog", { name: title })
    : page.getByRole("dialog").filter({ has: page.getByText(/^\d+ von \d+$/) });
}

/**
 * Waits until the empty chat has settled - either its input or the hint, which hides the input
 * from the accessibility tree while it is open - and then asserts that no hint is shown.
 */
async function expectChatWithoutHint(page: Page): Promise<void> {
  await expect(chatInput(page).or(hint(page))).toBeVisible({ timeout: 20_000 });
  await expect(hint(page)).toHaveCount(0);
}

async function signInAsAdmin(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signInSuccessfully(page, bootstrapAdmin.email, bootstrapAdmin.password, {
    route: "/login/system",
  });
  return { context, page };
}

/** More stations than any tour has; ends a walk that never reaches "Fertig". */
const MAX_STATIONS = 10;

/** The three stations of the tour, the same for every role. */
const STATIONS = ["Ihr Arbeitsbereich", "Fragen stellen", "Ihre Chats"];

const HINT_TEXT =
  "Drei kurze Schritte zeigen, wo Sie arbeiten, wie Sie fragen und wo Ihre Chats stehen. Den Rest erklärt opaa, wenn Sie es brauchen.";

/**
 * Pages through the open tour with "Weiter" up to "Fertig" and returns the titles of all stations.
 */
async function walkThroughTour(page: Page): Promise<string[]> {
  const counter = tourCard(page).getByText(/^\d+ von \d+$/);
  const titles: string[] = [];
  for (let step = 1; step <= MAX_STATIONS; step++) {
    await expect(counter).toHaveText(new RegExp(`^${step} von \\d+$`));
    const total = Number(/von (\d+)/.exec(await counter.innerText())?.[1]);
    titles.push((await tourCard(page).getByRole("heading").innerText()).trim());
    const isLast = step === total;
    const primary = tourCard(page).getByRole("button", { name: isLast ? "Fertig" : "Weiter" });
    await expect(primary).toBeFocused();
    await primary.click();
    if (isLast) {
      await expect(tourCard(page)).toHaveCount(0);
      return titles;
    }
  }
  throw new Error(`The tour did not end within ${MAX_STATIONS} stations`);
}

async function startTourFromProfileMenu(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Profil und Einstellungen" }).click();
  await page.getByRole("menuitem", { name: "Rundgang starten" }).click();
}

test.describe("Rundgang für neue Nutzer", () => {
  test("der erste Besuch zeigt den Hinweis, „Nicht jetzt“ erledigt ihn für das ganze Konto", async ({
    browser,
  }) => {
    const first = await signInAsAdmin(browser);
    await expect(hint(first.page)).toBeVisible({ timeout: 20_000 });
    await expect(first.page.getByRole("button", { name: "Rundgang starten" })).toBeFocused();
    await expect(hint(first.page)).toContainText(HINT_TEXT);
    await expectNoSeriousA11yViolations(first.page, "Hinweis „Neu hier?“ über dem leeren Chat");

    // Only an answer closes the hint, a click beside it does not.
    await first.page.mouse.click(5, 5);
    await expect(hint(first.page)).toBeVisible();

    const [marked] = await Promise.all([
      first.page.waitForResponse(
        (response) =>
          response.url().endsWith(MARKER_PATH) && response.request().method() === "PUT",
      ),
      hint(first.page).getByRole("button", { name: "Nicht jetzt" }).click(),
    ]);
    expect(marked.status()).toBe(204);
    await expect(hint(first.page)).toHaveCount(0);
    await expect(chatInput(first.page)).toBeFocused();

    // A second browser of the same account: the answer is kept on the server, not in the browser.
    const second = await signInAsAdmin(browser);
    await expectChatWithoutHint(second.page);
    await second.page.reload();
    await expectChatWithoutHint(second.page);

    await second.context.close();
    await first.context.close();
  });

  test("der Rundgang startet über das Profil, auch außerhalb eines Chats", async ({ browser }) => {
    const { context, page } = await signInAsAdmin(browser);
    await expect(chatInput(page)).toBeVisible({ timeout: 20_000 });

    await startTourFromProfileMenu(page);
    await expect(tourCard(page, "Ihr Arbeitsbereich")).toBeVisible();
    await expect(page.getByRole("button", { name: "Weiter" })).toBeFocused();
    await expectNoSeriousA11yViolations(page, "Rundgang, Station „Ihr Arbeitsbereich“");
    await page.keyboard.press("ArrowRight");
    await expect(tourCard(page, "Fragen stellen")).toBeVisible();
    // One ring around the question field and the chip "@Space-Wissen" above it.
    const cutout = page.getByTestId("quick-tour-cutout");
    const chip = page.locator('[data-tour-anchor="space-knowledge"]:visible').first();
    const field = page.locator('[data-tour-anchor="chat-input"]:visible').first();
    await expect
      .poll(async () => {
        const [ring, top, bottom] = [
          await cutout.boundingBox(),
          await chip.boundingBox(),
          await field.boundingBox(),
        ];
        if (!ring || !top || !bottom) return false;
        return ring.y <= top.y && ring.y + ring.height >= bottom.y + bottom.height;
      })
      .toBe(true);
    await page.keyboard.press("ArrowLeft");
    await expect(tourCard(page, "Ihr Arbeitsbereich")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tourCard(page)).toHaveCount(0);
    await expect(chatInput(page)).toBeFocused();

    // Away from the chat the menu opens a new chat first, because the stations explain the chat.
    await page
      .getByRole("navigation", { name: "Globale Navigation" })
      .getByRole("link", { name: "Katalog" })
      .click();
    await expect(page).toHaveURL(/\/catalog/);
    await startTourFromProfileMenu(page);
    await expect(tourCard(page, "Ihr Arbeitsbereich")).toBeVisible();
    await expect(page).toHaveURL(/\/spaces\/[^/]+\/chats\/[^/]+$/);

    const titles = await walkThroughTour(page);
    expect(titles).toEqual(STATIONS);
    await expect(chatInput(page)).toBeFocused();

    await context.close();
  });

  test("„Rundgang starten“ im Hinweis führt eine Person ohne Systemverwaltung durch dieselben drei Schritte", async ({
    browser,
  }) => {
    const address = uniqueAddress("frieda.lang");
    const password = "Lindenblatt-Morgentau-4471";
    const adminContext = await browser.newContext();
    const admin = await adminContext.newPage();
    await acceptConfirmDialogs(admin);
    await signInSuccessfully(admin, bootstrapAdmin.email, bootstrapAdmin.password, {
      route: "/login/system",
    });
    await configureSmtp(admin);
    await enableLocalAccounts(admin);
    await createActiveAccount(
      admin,
      browser,
      { email: address, displayName: "Frieda Lang", reason: "Sachgebiet Bürgerservice" },
      password,
    );
    await adminContext.close();

    const context = await browser.newContext();
    const page = await context.newPage();
    await signInSuccessfully(page, address, password);
    await expect(hint(page)).toBeVisible({ timeout: 20_000 });
    await expect(hint(page)).toContainText(HINT_TEXT);

    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith(MARKER_PATH) && response.request().method() === "PUT",
      ),
      hint(page).getByRole("button", { name: "Rundgang starten" }).click(),
    ]);
    await expect(tourCard(page, "Ihr Arbeitsbereich")).toBeVisible();
    const titles = await walkThroughTour(page);
    expect(titles).toEqual(STATIONS);
    await expect(chatInput(page)).toBeFocused();

    // Starting the tour answered the hint as well.
    await page.reload();
    await expectChatWithoutHint(page);

    await context.close();
  });

  test("ein Tipp erscheint einmal im Kontext und lässt sich in den Einstellungen zurücksetzen und abschalten", async ({
    browser,
  }) => {
    const { context, page } = await signInAsAdmin(browser);
    await expect(chatInput(page)).toBeVisible({ timeout: 20_000 });
    const catalogTip = page.getByRole("dialog", { name: "Wissen im Katalog" });
    const anyTip = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "Verstanden" }) });

    /** Opens the catalog and settles every other tip that is relevant there first. */
    async function openCatalog(): Promise<void> {
      await page
        .getByRole("navigation", { name: "Globale Navigation" })
        .getByRole("link", { name: "Katalog" })
        .click();
      await expect(page).toHaveURL(/\/catalog/);
      for (let i = 0; i < 6; i++) {
        await expect(anyTip).toBeVisible();
        if (await catalogTip.isVisible()) return;
        await anyTip.getByRole("button", { name: "Verstanden" }).click();
      }
    }

    await openCatalog();
    await expect(catalogTip).toBeVisible();
    // No scrim: the page beside the tip stays usable, and the tip does not take the focus.
    await expect(catalogTip.getByRole("button", { name: "Verstanden" })).not.toBeFocused();
    await expectNoSeriousA11yViolations(page, "Tipp „Wissen im Katalog“");
    const [seen] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().endsWith(TIPS_SEEN_PATH) && response.request().method() === "PUT",
      ),
      catalogTip.getByRole("button", { name: "Verstanden" }).click(),
    ]);
    expect(seen.status()).toBe(204);
    await expect(catalogTip).toHaveCount(0);

    // Seen is kept on the account: after a reload the catalog shows no tip again.
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
    await expect(catalogTip).toHaveCount(0);

    await page.goto("/settings");
    const help = page.getByRole("region", { name: "Tipps anzeigen" });
    await expect(page.getByRole("heading", { name: "Hilfe beim Einstieg" })).toBeVisible();
    await page.getByRole("button", { name: "Tipps zurücksetzen" }).click();
    await expect(page.getByText("Alle Tipps erscheinen wieder.")).toBeVisible();

    await openCatalog();
    await expect(catalogTip).toBeVisible();
    const [off] = await Promise.all([
      page.waitForResponse(
        (response) => response.url().endsWith(TIPS_PATH) && response.request().method() === "PUT",
      ),
      catalogTip.getByRole("button", { name: "Keine Tipps mehr" }).click(),
    ]);
    expect(off.status()).toBe(204);
    await expect(anyTip).toHaveCount(0);

    await page.goto("/settings");
    const toggle = page.getByRole("switch", { name: "Tipps anzeigen" });
    await expect(toggle).not.toBeChecked();
    await expect(help).toBeVisible();
    // Back on, so later runs against the same stack start from the default.
    await toggle.click();
    await expect(toggle).toBeChecked();

    await context.close();
  });
});
