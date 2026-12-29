import { expect, test } from "@playwright/test";

/** Hold the wall and its first image independently so a fast network cannot mask a jump. */
test("loading notes scroll without animated paints and a late photo leaves the next note in place", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 680 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  let showNotes!: () => void;
  let showPhoto!: () => void;
  const notes = new Promise<void>(resolve => { showNotes = resolve; });
  const photo = new Promise<void>(resolve => { showPhoto = resolve; });
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1:4173" || url.pathname.startsWith("/_vercel")) return route.abort();
    if (url.pathname === "/api/tributes") {
      await notes;
      return route.fulfill({ json: Array.from({ length: 8 }, (_, i) => ({
        id: String(i), type: "message", title: null, content: "A short note.", public_author_label: "A friend",
        submitted_at: "2024-01-01T12:00:00Z", image_data_url: i === 0 ? "/late.svg" : null
      })) });
    }
    if (url.pathname === "/late.svg") {
      await photo;
      return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"/>' });
    }
    return route.continue();
  });
  await page.goto("/");
  const wall = page.locator(".tribute-grid");
  await expect(wall.locator(".loading-tribute-card")).toHaveCount(6);
  const effects = await wall.evaluate(grid => grid.getAnimations({ subtree: true }).map(animation =>
    (animation.effect as KeyframeEffect).getKeyframes().flatMap(frame => Object.keys(frame))));
  expect(effects.length).toBeGreaterThan(0);
  expect(effects.length).toBeLessThanOrEqual(6);
  expect(effects.flat()).not.toContain("backgroundPosition");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => wall.evaluate(grid => grid.getAnimations({ subtree: true }).length)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 320));
  showNotes();
  const second = wall.getByRole("article").nth(1);
  await expect(second).toBeVisible();
  const before = (await second.boundingBox())!.y;
  showPhoto();
  await wall.locator("img").evaluate(img => (img as HTMLImageElement).decode());
  await expect(wall.locator("img")).toBeVisible();
  expect((await second.boundingBox())!.y).toBeCloseTo(before, 0);
  expect(await page.evaluate(() => window.scrollY)).toBe(320);
});
