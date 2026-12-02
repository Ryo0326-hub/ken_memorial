import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { App } from "@/App";

vi.mock("@/pages/KenChatPage", () => {
  throw new Error("Synthetic route download failure");
});

it("recovers navigation when a deferred page failed to download", async () => {
  window.history.replaceState({}, "", "/chat");
  const user = userEvent.setup();
  render(<App />);

  expect(screen.getByRole("status")).toHaveTextContent("Opening the memory guide");
  expect(await screen.findByRole("alert")).toHaveTextContent("This page couldn’t load");
  expect(screen.getByRole("button", { name: "Reload page" })).toBeVisible();

  await user.click(screen.getByRole("link", { name: "Guidelines" }));
  expect(screen.getByRole("heading", { name: "Memorial Guidelines" })).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
