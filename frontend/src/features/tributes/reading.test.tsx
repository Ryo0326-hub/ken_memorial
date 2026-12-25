import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { App } from "@/App";
import { jsonResponse, mockApi, publicTribute } from "@/test/api";

function start() {
  mockApi(url => url.pathname === "/api/tributes" ? jsonResponse([publicTribute({ has_image: true, content: "A short note." })]) : undefined);
  render(<App />);
  return userEvent.setup();
}

it("returns to the same short message and photo trigger after zooming", async () => {
  const user = start();
  const opener = await screen.findByRole("button", { name: /Read the full message/ });
  await user.click(opener);
  const note = screen.getByRole("dialog", { name: /Full message/ });
  const photo = within(note).getByRole("button", { name: "Open tribute image" });
  note.scrollTop = 35;
  await user.click(photo);
  const viewer = screen.getByRole("dialog", { name: "Tribute photo" });
  const image = within(viewer).getByRole("img");
  await user.dblClick(image);
  expect(image.style.transform).toContain("scale(2)");
  fireEvent.keyDown(viewer, { key: "0" });
  expect(image.style.transform).toContain("scale(1)");
  fireEvent(viewer, new Event("cancel", { cancelable: true }));
  expect(note.scrollTop).toBe(35);
  expect(photo).toHaveFocus();
  await user.click(within(note).getByRole("button", { name: "Close full message" }));
  expect(opener).toHaveFocus();
  expect(screen.getByRole("contentinfo")).toHaveTextContent("For Ken, by Ryo");
});

it("keeps the photo open on a zoomed drag and dismisses it on a downward swipe at fit", async () => {
  const user = start();
  await user.click(await screen.findByRole("button", { name: "Open tribute image" }));
  const image = screen.getByRole("img", { name: "Tribute memory full view" });
  const swipe = () => {
    touch(image, "pointerdown", 1, 30, 10);
    touch(image, "pointerup", 1, 30, 150);
  };
  await user.click(screen.getByRole("button", { name: "Zoom in" }));
  swipe();
  expect(image).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Reset zoom" }));
  swipe();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("previews paper and pen changes without losing the draft", async () => {
  const user = start();
  await screen.findByText("A short note.");
  await user.click(screen.getByRole("link", { name: "Send Message" }));
  const draft = screen.getByPlaceholderText("Anything…");
  await user.type(draft, "Draft");
  await user.click(screen.getByRole("radio", { name: "Mint" }));
  await user.keyboard("{ArrowRight}");
  expect(screen.getByRole("radio", { name: "Lavender" })).toBeChecked();
  await user.click(screen.getByRole("radio", { name: "Fountain Pen" }));
  expect(draft).toHaveClass("note-lavender", "pen-fountain");
  expect(draft).toHaveValue("Draft");
});

/** JSDOM versions without PointerEvent still dispatch the standard event fields. */
function touch(target: Element, type: string, pointerId: number, clientX: number, clientY: number) {
  fireEvent(target, Object.assign(new Event(type, { bubbles: true }), { pointerId, clientX, clientY, pointerType: "touch" }));
}

it("allows pinch then pan without treating the last finger as dismissal", async () => {
  const user = start();
  await user.click(await screen.findByRole("button", { name: "Open tribute image" }));
  const image = screen.getByRole("img", { name: "Tribute memory full view" });
  Object.defineProperty(image, "offsetWidth", { value: 200 });
  touch(image, "pointerdown", 1, 40, 10);
  touch(image, "pointerdown", 2, 80, 10);
  touch(image, "pointermove", 2, 120, 10);
  touch(image, "pointerup", 2, 120, 10);
  touch(image, "pointermove", 1, 220, 10);
  touch(image, "pointerup", 1, 220, 150);
  expect(image.style.transform).toContain("translate(100px,0px) scale(2)");
  expect(image).toBeVisible();
});

it("dismisses a note only when the downward swipe starts at the top", async () => {
  const user = start();
  await user.click(await screen.findByRole("button", { name: /Read the full message/ }));
  const dialog = screen.getByRole("dialog");
  const swipe = () => {
    fireEvent.touchStart(dialog, { touches: [{ clientX: 40, clientY: 50 }] });
    fireEvent.touchEnd(dialog, { changedTouches: [{ clientX: 50, clientY: 170 }] });
  };
  dialog.scrollTop = 100;
  swipe();
  expect(dialog).toBeVisible();
  dialog.scrollTop = 0;
  swipe();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("does not add an ellipsis to a short message containing supplementary characters", async () => {
  const content = "🌿".repeat(95);
  mockApi(url => url.pathname === "/api/tributes" ? jsonResponse([publicTribute({ content })]) : undefined);
  render(<App />);
  expect(await screen.findByText(content)).toBeVisible();
});

it("preserves each note's attachment when changing filters with arrow keys", async () => {
  mockApi(url => url.pathname === "/api/tributes" ? jsonResponse([
    ...(!url.searchParams.has("anonymous") ? [publicTribute({ id: "anonymous" })] : []),
    publicTribute({ id: "named", is_anonymous: false, public_author_label: "Test friend", title: "Test note" })
  ]) : undefined);
  const user = userEvent.setup();
  render(<App />);
  const pin = (await screen.findByText("Test note")).closest("article")?.dataset.attachment;
  expect(pin).toBeTruthy();
  await user.click(screen.getByRole("radio", { name: "All" }));
  await user.keyboard("{ArrowRight}");
  expect(screen.getByRole("radio", { name: "Named" })).toBeChecked();
  expect((await screen.findByText("Test note")).closest("article")?.dataset.attachment).toBe(pin);
  expect(screen.getAllByRole("article")).toHaveLength(1);
});

it("keeps the selected pen and color accessible without relying on color alone", async () => {
  const user = start();
  await screen.findByText("A short note.");
  await user.click(screen.getByRole("link", { name: "Send Message" }));
  const group = screen.getByRole("radiogroup", { name: "Pen style" });
  expect(within(group).getAllByRole("radio")).toHaveLength(3);
  expect(within(group).getByRole("radio", { checked: true })).toHaveAccessibleName("Classic Pen");
  expect(within(screen.getByRole("radiogroup", { name: "Sticky note color" })).getAllByRole("radio")).toHaveLength(3);
});

it("handles a double tap even if the device also synthesizes a double click", async () => {
  const user = start();
  await user.click(await screen.findByRole("button", { name: "Open tribute image" }));
  const image = screen.getByRole("img", { name: "Tribute memory full view" });
  for (const id of [1, 2]) {
    touch(image, "pointerdown", id, 10, 20);
    touch(image, "pointerup", id, 10, 20);
  }
  fireEvent.doubleClick(image);
  expect(image.style.transform).toContain("scale(2)");
});

it("leaves AI consent optional and allows keyboard toggling", async () => {
  const user = start();
  await screen.findByText("A short note.");
  await user.click(screen.getByRole("link", { name: "Send Message" }));
  const consent = screen.getByRole("checkbox", { name: /Optional: allow AI/ });
  expect(consent).not.toBeChecked();
  expect(consent).not.toBeRequired();
  consent.focus();
  await user.keyboard(" ");
  expect(consent).toBeChecked();
  await user.keyboard(" ");
  expect(consent).not.toBeChecked();
});
