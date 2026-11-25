import { expect, test, type Page } from "@playwright/test";

// Explicit synthetic fixtures: never load memorial records or the live API.
const tribute = {
  id: "baseline-tribute", type: "message", title: "A synthetic memory",
  content: "A kind memory shared by a test friend.", display_mode: "anonymous",
  relationship_to_ken: null, year_tag: null, occasion_date: null, image_data_url: null,
  sticky_note_color: "mint", pen_style: "classic", paper_theme: "plain", decorations: [],
  public_display_name: "Anonymous", public_author_label: "Anonymous", is_anonymous: true,
  submitted_at: "2024-01-01T12:00:00Z", created_at: "2024-01-01T12:00:00Z",
  approved_at: "2024-01-02T12:00:00Z", is_featured: false, has_image: false,
};

const diagnostics = new WeakMap<Page, string[]>();

test.afterEach(async ({ page }) => {
  expect(diagnostics.get(page)).toEqual([]);
});

test.beforeEach(async ({ page }) => {
  const unexpected: string[] = [];
  diagnostics.set(page, unexpected);
  page.on("pageerror", error => unexpected.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== "http://127.0.0.1:4173") {
      // External fonts/telemetry are deliberately unavailable in the baseline.
      await route.abort();
      return;
    }
    if (url.pathname === "/api/tributes" && request.method() === "GET") {
      await route.fulfill({ json: [tribute] });
    } else if (url.pathname === "/api/tributes" && request.method() === "POST") {
      expect(request.postDataJSON()).toMatchObject({ ai_consent: false, display_mode: "anonymous", submitted_name: null });
      await route.fulfill({ status: 201, json: { id: "submitted-test" } });
    } else if (url.pathname.startsWith("/api/")) {
      unexpected.push(`${request.method()} ${url.pathname}`);
      await route.abort();
    } else {
      await route.continue();
    }
  });
  // Store only test diagnostics, never any application data.
  test.info().annotations.push({ type: "baseline", description: "Synthetic fixtures; screenshots are review artifacts, not pixel-golden assertions." });
});

test("wall and submission remain usable on desktop and mobile", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(page.getByText("A synthetic memory")).toBeVisible();
  await expect(page.getByText("- Anonymous")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("wall.png"), fullPage: true, animations: "disabled" });
  await testInfo.attach("Wall baseline", { path: testInfo.outputPath("wall.png"), contentType: "image/png" });
  await page.getByRole("link", { name: "Send Message" }).click();
  await expect(page.getByRole("heading", { name: "Leave a Message" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Optional: allow AI/ })).not.toBeChecked();
  await page.getByLabel("Display Preference").selectOption("anonymous");
  await page.getByPlaceholder("Anything…").fill("A synthetic tribute for the baseline test.");
  await page.screenshot({ path: testInfo.outputPath("submission.png"), fullPage: true, animations: "disabled" });
  await testInfo.attach("Submission baseline", { path: testInfo.outputPath("submission.png"), contentType: "image/png" });
  await page.getByRole("button", { name: "Submit tribute" }).click();
  await expect(page.getByText(/awaiting moderation/)).toBeVisible();
});
