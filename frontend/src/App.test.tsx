import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { jsonResponse, mockApi, publicTribute } from "./test/api";

describe("existing memorial experience", () => {
  it("loads image-light public tributes and filters anonymous authors", async () => {
    mockApi((url) => {
      if (url.pathname !== "/api/tributes") return;
      expect(url.searchParams.get("include_images")).toBe("false");
      return jsonResponse(url.searchParams.get("anonymous") === "true"
        ? [publicTribute()]
        : [publicTribute(), publicTribute({ id: "named", title: "Named memory", display_mode: "named", public_author_label: "Test friend", is_anonymous: false })]);
    });
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByText("Named memory")).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "Filter tributes by author visibility" }), "true");
    await waitFor(() => expect(screen.queryByText("Named memory")).not.toBeInTheDocument());
    expect(screen.getByText("A synthetic memory")).toBeInTheDocument();
  });

  it("keeps memory-recollection records readable in the current message view", async () => {
    mockApi(url => url.pathname === "/api/tributes" ? jsonResponse([publicTribute({ type: "memory_recollection", title: null, paper_theme: "wildflower_corners" })]) : undefined);
    render(<App />);
    expect(await screen.findByText("A kind memory shared by a test friend.")).toBeVisible();
    expect(screen.getByText("- Anonymous")).toBeVisible();
  });

  it("navigates to submission and submits anonymously with separate consent off", async () => {
    let submitted: Record<string, unknown> | undefined;
    mockApi((url, init) => {
      if (url.pathname !== "/api/tributes") return;
      if (init.method !== "POST") return jsonResponse([]);
      submitted = JSON.parse(String(init.body));
      return jsonResponse({ id: "created-test-tribute" }, 201);
    });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/No approved tributes match/);
    await user.click(screen.getByRole("link", { name: "Send Message" }));
    expect(window.location.pathname).toBe("/submit");
    expect(screen.getByRole("checkbox", { name: /Optional: allow AI/ })).not.toBeChecked();
    await user.selectOptions(screen.getByLabelText("Display Preference"), "anonymous");
    await user.type(screen.getByPlaceholderText("Anything…"), "A synthetic message shared by a friend.");
    await user.click(screen.getByRole("button", { name: "Submit tribute" }));
    expect(await screen.findByText(/awaiting moderation/)).toBeVisible();
    expect(submitted).toMatchObject({ type: "message", display_mode: "anonymous", submitted_name: null, ai_consent: false, paper_theme: "plain", decorations: [] });
  });

  it("displays server validation errors without losing the draft", async () => {
    window.history.replaceState({}, "", "/submit");
    mockApi((url, init) => url.pathname === "/api/tributes" && init.method === "POST"
      ? jsonResponse({ detail: [{ msg: "Test validation rejection" }] }, 422) : undefined);
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByLabelText("Display Preference"), "anonymous");
    await user.type(screen.getByPlaceholderText("Anything…"), "Keep this synthetic draft after an error.");
    await user.click(screen.getByRole("button", { name: "Submit tribute" }));
    expect(await screen.findByText("Test validation rejection")).toBeVisible();
    expect(screen.getByPlaceholderText("Anything…")).toHaveValue("Keep this synthetic draft after an error.");
  });

  it("clears expired admin credentials and returns to login", async () => {
    localStorage.setItem("ken_admin_token", "synthetic-expired-token");
    window.history.replaceState({}, "", "/admin/tributes");
    mockApi(url => url.pathname.startsWith("/api/admin/") ? jsonResponse({ detail: "Invalid or expired token" }, 401) : undefined);
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe("/admin/login"));
    expect(localStorage.getItem("ken_admin_token")).toBeNull();
    expect(screen.getByRole("heading", { name: /Admin Login/i })).toBeVisible();
  });
});
