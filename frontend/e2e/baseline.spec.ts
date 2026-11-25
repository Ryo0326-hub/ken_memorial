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

test.beforeEach(async ({ page, context }) => {
  const unexpected: string[] = [];
  diagnostics.set(page, unexpected);
  context.on("weberror", error => unexpected.push(error.error().message));
  await context.routeWebSocket("**/*", socket => {
    unexpected.push(`Unexpected WebSocket: ${socket.url()}`);
    socket.close();
  });
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const knownFont = request.method() === "GET" && (
      (url.origin === "https://fonts.googleapis.com" && url.pathname === "/css2" && request.resourceType() === "stylesheet") ||
      (url.origin === "https://fonts.gstatic.com" && request.resourceType() === "font")
    );
    const knownTelemetry = request.method() === "GET" && request.resourceType() === "script" && (
      (url.origin === "http://127.0.0.1:4173" && url.pathname === "/_vercel/speed-insights/script.js") ||
      (url.origin === "https://va.vercel-scripts.com" && url.pathname === "/v1/speed-insights/script.js")
    );
    if (knownFont || knownTelemetry) {
      await route.abort();
      return;
    }
    if (url.origin !== "http://127.0.0.1:4173") {
      unexpected.push(`Unexpected request: ${request.method()} ${url.href}`);
      await route.abort();
    } else if (url.pathname === "/api/tributes" && request.method() === "GET") {
      await route.fulfill({ json: [tribute] });
    } else if (url.pathname === "/api/tributes" && request.method() === "POST") {
      expect(request.postDataJSON()).toMatchObject({ ai_consent: false, display_mode: "anonymous", submitted_name: null });
      await route.fulfill({ status: 201, json: { id: "submitted-test" } });
    } else if (request.method() === "GET" && (
      (request.resourceType() === "document" && ["/", "/submit"].includes(url.pathname)) ||
      (url.pathname.startsWith("/assets/") && ["script", "stylesheet"].includes(request.resourceType())) ||
      (request.resourceType() === "image" && /\.(png|jpg|gif|svg)$/.test(url.pathname))
    )) {
      await route.continue();
    } else {
      unexpected.push(`Unexpected request: ${request.method()} ${url.href}`);
      await route.abort();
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

test("network guard records and blocks unexpected external destinations", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await fetch("https://unexpected.example.invalid/guard-probe").catch(() => undefined);
  });
  expect(diagnostics.get(page)).toEqual(["Unexpected request: GET https://unexpected.example.invalid/guard-probe"]);
  const popup = await context.newPage();
  await popup.goto("/");
  await popup.evaluate(async () => {
    await fetch("/health").catch(() => undefined);
    await fetch("/api").catch(() => undefined);
    new WebSocket("ws://127.0.0.1:4173/guard-probe");
  });
  await expect.poll(() => diagnostics.get(page)).toEqual([
    "Unexpected request: GET https://unexpected.example.invalid/guard-probe",
    "Unexpected request: GET http://127.0.0.1:4173/health",
    "Unexpected request: GET http://127.0.0.1:4173/api",
    "Unexpected WebSocket: ws://127.0.0.1:4173/guard-probe",
  ]);
  await popup.close();
  // This request is deliberate: consume the expected diagnostic before teardown.
  diagnostics.get(page)!.length = 0;
});
