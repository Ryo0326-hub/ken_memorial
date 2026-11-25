import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { adminTribute, jsonResponse, mockApi, publicTribute } from "./test/api";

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


it("saves moderation fields with explicit nulls, then performs a quick action", async () => {
  localStorage.setItem("ken_admin_token", "synthetic-admin-token");
  window.history.replaceState({}, "", "/admin/tributes");
  let record = adminTribute({ type: "memory_recollection", title: null, occasion_date: "2024-01-01", paper_theme: "wildflower_corners" });
  let patch: Record<string, unknown> | undefined;
  let approved = false;
  mockApi((url, init) => {
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer synthetic-admin-token");
    if (url.pathname === "/api/admin/ai/personas" || url.pathname === "/api/admin/ai/feedback") return jsonResponse([]);
    if (url.pathname === "/api/admin/tributes") {
      expect(url.searchParams.get("status")).toBe("pending");
      return jsonResponse(approved ? [] : [record]);
    }
    if (url.pathname === `/api/admin/tributes/${record.id}` && init.method === "PATCH") {
      patch = JSON.parse(String(init.body));
      record = { ...record, occasion_date: null, moderation_notes: "Synthetic review" };
      return jsonResponse(record);
    }
    if (url.pathname === `/api/admin/tributes/${record.id}/approve` && init.method === "POST") {
      expect(init.body).toBeUndefined();
      approved = true;
      return jsonResponse({ ...record, status: "approved" });
    }
  });
  const user = userEvent.setup();
  render(<App />);
  await user.clear(await screen.findByLabelText("Occasion Date"));
  await user.type(screen.getByLabelText("Moderation Notes"), "Synthetic review");
  await user.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(patch).toMatchObject({ occasion_date: null, moderation_notes: "Synthetic review", paper_theme: "wildflower_corners", decorations: [], ai_consent: false, ai_consent_basis: null }));
  expect(patch).not.toHaveProperty("type");
  expect(patch).not.toHaveProperty("sticky_note_color");
  await screen.findByRole("button", { name: "Save Changes" });
  await user.click(screen.getByRole("button", { name: "Approve" }));
  expect(await screen.findByText("No tributes found for this status.")).toBeVisible();
});

it("keeps login errors local and stores a successful login token", async () => {
  window.history.replaceState({}, "", "/admin/login");
  let attempts = 0;
  mockApi((url, init) => {
    if (url.pathname === "/api/admin/login" && init.method === "POST") {
      expect(new Headers(init.headers).has("authorization")).toBe(false);
      expect(JSON.parse(String(init.body))).toEqual({ email: "admin@example.test", password: "synthetic-password" });
      return ++attempts === 1 ? jsonResponse({ detail: "Invalid credentials" }, 401) : jsonResponse({ access_token: "synthetic-login-token", token_type: "bearer" });
    }
    if (url.pathname.startsWith("/api/admin/")) {
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer synthetic-login-token");
      return jsonResponse([]);
    }
  });
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByLabelText("Admin Email"), "admin@example.test");
  await user.type(screen.getByLabelText("Password"), "synthetic-password");
  await user.click(screen.getByRole("button", { name: "Sign In" }));
  expect(await screen.findByText("Invalid credentials")).toBeVisible();
  expect(localStorage.getItem("ken_admin_token")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Sign In" }));
  expect(await screen.findByRole("heading", { name: "Moderation Dashboard" })).toBeVisible();
  expect(localStorage.getItem("ken_admin_token")).toBe("synthetic-login-token");
});
