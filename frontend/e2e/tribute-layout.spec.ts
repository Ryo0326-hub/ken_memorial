import { expect, test } from "@playwright/test";

/** Each viewport gets an isolated wall without any real records, analytics or external assets. */
for (const width of [320, 390, 430, 768, 1024, 1440]) {
  test("wall and stationery at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 880 });
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://127.0.0.1:4173" || route.request().method() !== "GET") return route.abort();
      if (url.pathname === "/api/tributes") {
        return route.fulfill({ json: Array.from({ length: 6 }, (_, index) => ({
          id: String(index), type: "message", title: "Test " + index, public_author_label: "Anonymous",
          sticky_note_color: ["sky", "mint", "lavender"][index % 3], pen_style: "classic",
          submitted_at: "2024-01-01T12:00:00Z", content: "A sample message. ".repeat(1 + index * 4),
          image_data_url: index === 0 ? "/paper-airplane-icons8.png" : null
        })) });
      }
      if (url.pathname.startsWith("/api") || url.pathname.startsWith("/_vercel")) return route.abort();
      return route.continue();
    });
    await page.goto("/");
    const wall = page.locator(".tribute-grid");
    await expect(wall.getByRole("article")).toHaveCount(6);
    if (width < 640) {
      // Keep the last note clear of the dotted edge when the single column has no trailing row gap.
      const gap = await wall.getByRole("article").last().evaluate(note => {
        const panel = note.closest(".content-panel")!;
        return panel.getBoundingClientRect().bottom - parseFloat(getComputedStyle(panel).borderBottomWidth)
          - note.getBoundingClientRect().bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(16);
    }
    const title = page.getByRole("heading", { name: "Tribute Wall" });
    const filter = page.getByRole("radiogroup", { name: "Filter tributes by author visibility" });
    await expect(page.locator(".home-tribute-wall .content-panel")).toHaveCSS("border-top-style", "dotted");
    await expect(page.getByRole("contentinfo")).toHaveText("For Ken, by Ryo");
    expect((await title.boundingBox())!.x).toBeCloseTo((await wall.boundingBox())!.x, 0);
    const bar = (await filter.boundingBox())!;
    const board = (await wall.boundingBox())!;
    expect(bar.x + bar.width / 2).toBeCloseTo(board.x + board.width / 2, 0);
    expect(bar.height).toBeLessThanOrEqual(36);
    expect(bar.width).toBeLessThanOrEqual(250);
    for (const label of await filter.locator("span").all()) {
      expect(await label.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    }
    // The background must not rescale when the filtered wall gets shorter.
    const backdrop = await page.locator("body").evaluate(node => getComputedStyle(node).backgroundSize);
    expect(backdrop).not.toContain("auto");
    const count = await wall.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length);
    expect(count).toBe(width < 640 ? 1 : width < 960 ? 2 : 3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const first = wall.getByRole("button", { name: /Read the full message/ }).first();
    await first.focus();
    await page.keyboard.press("Enter");
    const note = page.getByRole("dialog", { name: /Full message/ });
    await note.getByRole("button", { name: "Open tribute image" }).click();
    await expect(page.getByRole("dialog", { name: "Tribute photo" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(note.getByRole("button", { name: "Open tribute image" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(first).toBeFocused();
    await page.getByRole("link", { name: "Send Message" }).click();
    await expect(page.getByRole("radiogroup")).toHaveCount(2);
    const consent = page.getByRole("checkbox", { name: /Optional: allow AI/ });
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(consent).not.toBeChecked();
    await expect(consent).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await consent.check();
    await expect(consent).toBeChecked();
    await consent.uncheck();
    await expect(consent).toHaveCSS("background-color", "rgb(255, 255, 255)");
    for (const group of await page.getByRole("radiogroup").all()) {
      const rows = await group.getByRole("radio").evaluateAll(nodes =>
        nodes.map(node => Math.round(node.getBoundingClientRect().top)));
      expect(rows).toHaveLength(3);
      expect(new Set(rows).size).toBe(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
