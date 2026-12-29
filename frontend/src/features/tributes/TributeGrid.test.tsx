import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { deferred } from "@/test/deferred";
import { jsonResponse, mockApi, publicTribute } from "@/test/api";
import { TributeWall } from "./components/TributeWall";

it("leaves placeholders and single columns in normal flow, then packs real notes on wider screens", async () => {
  const response = deferred<Response>();
  mockApi(() => response.promise);
  const observe = vi.fn();
  const disconnect = vi.fn();
  const media = window.matchMedia("(max-width: 639px)");
  let narrow = true;
  const changes = new EventTarget();
  vi.spyOn(window, "matchMedia").mockReturnValue({
    ...media, get matches() { return narrow; },
    addEventListener: changes.addEventListener.bind(changes),
    removeEventListener: changes.removeEventListener.bind(changes),
  });
  vi.stubGlobal("ResizeObserver", class {
    observe = observe;
    unobserve = vi.fn();
    disconnect = disconnect;
  });
  render(<TributeWall />);
  expect(screen.getByText("Loading tributes")).toBeInTheDocument();
  expect(observe).not.toHaveBeenCalled();
  await act(async () => response.resolve(jsonResponse([publicTribute()])));
  const card = screen.getByRole("article");
  expect(observe).not.toHaveBeenCalled();
  expect(card.style.gridRowEnd).toBe("");
  narrow = false;
  act(() => { changes.dispatchEvent(new Event("change")); });
  expect(observe).toHaveBeenCalledWith(card);
  expect(card.style.gridRowEnd).toMatch(/^span /);
  narrow = true;
  act(() => { changes.dispatchEvent(new Event("change")); });
  expect(disconnect).toHaveBeenCalled();
  expect(card.style.gridRowEnd).toBe("");
});
