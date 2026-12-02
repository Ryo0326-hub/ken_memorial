import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { deferred } from "./test/deferred";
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
    const pens = within(screen.getByRole("radiogroup", { name: "Pen style" }));
    expect(pens.getByRole("button", { name: "Classic Pen", pressed: true })).toBeVisible();
    await user.click(pens.getByRole("button", { name: "Marker" }));
    expect(pens.getByRole("button", { name: "Fountain Pen" })).toBeVisible();
    await user.selectOptions(screen.getByLabelText("Display Preference"), "anonymous");
    await user.type(screen.getByPlaceholderText("Anything…"), "A synthetic message shared by a friend.");
    await user.click(screen.getByRole("button", { name: "Submit tribute" }));
    expect(await screen.findByText(/awaiting moderation/)).toBeVisible();
    expect(submitted).toMatchObject({ type: "message", display_mode: "anonymous", submitted_name: null, ai_consent: false, pen_style: "marker", paper_theme: "plain", decorations: [] });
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
    expect(screen.queryByText(/Restricted access/i)).not.toBeInTheDocument();
  });
});


it("saves moderation fields with explicit nulls, then performs a quick action", async () => {
  localStorage.setItem("ken_admin_token", "synthetic-admin-token");
  window.history.replaceState({}, "", "/admin/tributes");
  let record = adminTribute({ type: "memory_recollection", title: null, occasion_date: "2024-01-01", paper_theme: "wildflower_corners",
    ai_consent: true, ai_consent_basis: "submitter_opt_in", ai_use_status: "pending_review",
    ai_redacted_content: "An approved synthetic excerpt." });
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
      // Consent was withdrawn after this editor loaded the record.
      record = { ...record, occasion_date: null, moderation_notes: "Synthetic review",
        ai_consent: false, ai_consent_basis: null, ai_use_status: "excluded" };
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
  await waitFor(() => expect(patch).toEqual({ occasion_date: null, moderation_notes: "Synthetic review" }));
  expect(patch).not.toHaveProperty("type");
  expect(patch).not.toHaveProperty("sticky_note_color");
  await waitFor(() => expect(screen.getByLabelText("Valid AI consent recorded")).not.toBeChecked());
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


it("keeps the newest wall filter results when an earlier request finishes late", async () => {
  const old = deferred<Response>();
  let oldSignal: AbortSignal | null | undefined;
  mockApi((url, init) => {
    if (url.pathname !== "/api/tributes") return;
    if (!url.searchParams.has("anonymous")) { oldSignal = init.signal; return old.promise; }
    return jsonResponse([publicTribute({ title: "Current filter result" })]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.selectOptions(screen.getByRole("combobox", { name: "Filter tributes by author visibility" }), "true");
  expect(await screen.findByText("Current filter result")).toBeVisible();
  await act(async () => old.resolve(jsonResponse([publicTribute({ title: "Obsolete result" })])));
  expect(screen.getByText("Current filter result")).toBeVisible();
  expect(screen.queryByText("Obsolete result")).not.toBeInTheDocument();
  expect(oldSignal?.aborted).toBe(true);
});

it("does not replace the selected moderation queue with an older request", async () => {
  localStorage.setItem("ken_admin_token", "synthetic-admin-token");
  window.history.replaceState({}, "", "/admin/tributes");
  const old = deferred<Response>();
  mockApi(url => {
    if (url.pathname.startsWith("/api/admin/ai/")) return jsonResponse([]);
    if (url.pathname === "/api/admin/tributes") {
      return url.searchParams.get("status") === "pending" ? old.promise : jsonResponse([adminTribute({ title: "Current queue", status: "approved" })]);
    }
  });
  const user = userEvent.setup();
  render(<App />);
  await user.selectOptions(screen.getByLabelText(/^Status$/), "approved");
  expect(await screen.findByText("Current queue")).toBeVisible();
  await act(async () => old.resolve(jsonResponse([adminTribute({ title: "Obsolete queue" })])));
  expect(screen.getByText("Current queue")).toBeVisible();
  expect(screen.queryByText("Obsolete queue")).not.toBeInTheDocument();
});


it("supports history navigation, trailing slashes and the unknown-route page", async () => {
  window.history.replaceState({}, "", "/guidelines/");
  mockApi(url => url.pathname === "/api/tributes" ? jsonResponse([]) : undefined);
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByRole("heading", { name: "Memorial Guidelines", level: 1 })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Sharing a tribute" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Names and privacy" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Chat and reports" })).toBeVisible();
  await user.click(screen.getByRole("link", { name: "Send Message" }));
  expect(screen.getByRole("heading", { name: "Leave a Message" })).toBeVisible();
  act(() => { window.history.pushState({}, "", "/not-a-route"); window.dispatchEvent(new PopStateEvent("popstate")); });
  expect(screen.getByRole("heading", { name: "Page Not Found" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Return Home" }));
  expect(await screen.findByText(/No approved tributes match/)).toBeVisible();
});

it("opens and closes the full message and the independent image viewer", async () => {
  const text = "Synthetic long message. ".repeat(12);
  mockApi(url => url.pathname === "/api/tributes" ? jsonResponse([
    publicTribute({ id: "long", content: text, is_featured: true }),
    publicTribute({ id: "image", title: "Synthetic photo tribute", has_image: true }),
  ]) : undefined);
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Read the full message from Anonymous" }));
  const dialog = screen.getByRole("dialog", { name: "Full message from Anonymous" });
  expect(dialog).toHaveAttribute("open");
  expect(within(dialog).getByText(text.trim())).toBeVisible();
  fireEvent(dialog, new Event("cancel", { cancelable: true, bubbles: true }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Open tribute image" }));
  expect(screen.getByRole("img", { name: "Tribute memory full view" })).toHaveAttribute("src", "/api/tributes/image/image");
  await user.click(screen.getByRole("button", { name: "Close image viewer" }));
  expect(screen.queryByRole("img", { name: "Tribute memory full view" })).not.toBeInTheDocument();
});

it("validates photos, preserves selected style and submits successfully if local style storage is unavailable", async () => {
  window.history.replaceState({}, "", "/submit");
  let payload: Record<string, unknown> | undefined;
  mockApi((url, init) => {
    if (url.pathname !== "/api/tributes" || init.method !== "POST") return;
    payload = JSON.parse(String(init.body));
    return jsonResponse({ id: "synthetic-created" }, 201);
  });
  const user = userEvent.setup({ applyAccept: false });
  render(<App />);
  const input = screen.getByLabelText("Choose a photo");
  await user.upload(input, new File(["synthetic"], "invalid.txt", { type: "text/plain" }));
  expect(await screen.findByText("Please upload a JPEG, PNG, or WEBP image.")).toBeVisible();
  await user.upload(input, new File([new Uint8Array(3 * 1024 * 1024 + 1)], "large.png", { type: "image/png" }));
  expect(await screen.findByText("Image must be 3MB or smaller.")).toBeVisible();
  await user.upload(input, new File(["synthetic photo"], "small.png", { type: "image/png" }));
  expect(await screen.findByText("small.png")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Remove image" }));
  expect(screen.queryByText("small.png")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Sky" }));
  await user.click(screen.getByRole("button", { name: /Marker/ }));
  await user.selectOptions(screen.getByLabelText("Display Preference"), "anonymous");
  await user.type(screen.getByPlaceholderText("Anything…"), "Synthetic message with style preferences.");
  const original = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key === "ken_tribute_style_overrides") throw new DOMException("Quota exceeded", "QuotaExceededError");
    original.call(this, key, value);
  });
  await user.click(screen.getByRole("button", { name: "Submit tribute" }));
  expect(await screen.findByText(/awaiting moderation/)).toBeVisible();
  expect(payload).toMatchObject({ image_data_url: null, sticky_note_color: "sky", pen_style: "marker", ai_consent: false });
});

it("does not finish a login after leaving its page", async () => {
  window.history.replaceState({}, "", "/admin/login");
  const pending = deferred<Response>();
  let signal: AbortSignal | null | undefined;
  mockApi((url, init) => {
    if (url.pathname === "/api/admin/login") { signal = init.signal; return pending.promise; }
    if (url.pathname === "/api/tributes") return jsonResponse([]);
  });
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByLabelText("Admin Email"), "admin@example.test");
  await user.type(screen.getByLabelText("Password"), "synthetic-password");
  await user.click(screen.getByRole("button", { name: "Sign In" }));
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await act(async () => pending.resolve(jsonResponse({ access_token: "obsolete-token", token_type: "bearer" })));
  expect(window.location.pathname).toBe("/");
  expect(localStorage.getItem("ken_admin_token")).toBeNull();
  expect(signal?.aborted).toBe(true);
});

it("does not invalidate a new admin login when an old write responds 401", async () => {
  localStorage.setItem("ken_admin_token", "old-token");
  window.history.replaceState({}, "", "/admin/tributes/pending");
  const pending = deferred<Response>();
  let writeStarted = false;
  mockApi((url, init) => {
    if (url.pathname === "/api/admin/login") return jsonResponse({ access_token: "new-token", token_type: "bearer" });
    if (url.pathname.startsWith("/api/admin/ai/")) return jsonResponse([]);
    if (url.pathname === "/api/admin/tributes") return jsonResponse([adminTribute()]);
    if (url.pathname === "/api/admin/tributes/tribute-test-1" && init.method === "PATCH") {
      writeStarted = true;
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer old-token");
      return pending.promise;
    }
  });
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByLabelText("Moderation Notes"), "A pending synthetic edit");
  await user.click(screen.getByRole("button", { name: "Save Changes" }));
  expect(writeStarted).toBe(true);
  await user.click(screen.getByRole("button", { name: "Logout" }));
  await user.type(screen.getByLabelText("Admin Email"), "admin@example.test");
  await user.type(screen.getByLabelText("Password"), "synthetic-password");
  await user.click(screen.getByRole("button", { name: "Sign In" }));
  expect(await screen.findByRole("heading", { name: "Moderation Dashboard" })).toBeVisible();
  await act(async () => pending.resolve(jsonResponse({ detail: "Expired" }, 401)));
  expect(localStorage.getItem("ken_admin_token")).toBe("new-token");
  expect(window.location.pathname).toBe("/admin/tributes");
});

it("cancels the companion governance request when the other load fails", async () => {
  localStorage.setItem("ken_admin_token", "synthetic-admin-token");
  window.history.replaceState({}, "", "/admin/tributes");
  const pending = deferred<Response>();
  let signal: AbortSignal | null | undefined;
  mockApi((url, init) => {
    if (url.pathname === "/api/admin/tributes") return jsonResponse([]);
    if (url.pathname === "/api/admin/ai/personas") return jsonResponse({ detail: "Synthetic governance failure" }, 503);
    if (url.pathname === "/api/admin/ai/feedback") { signal = init.signal; return pending.promise; }
  });
  const user = userEvent.setup();
  render(<App />);
  expect(await screen.findByText("Synthetic governance failure")).toBeVisible();
  await user.click(screen.getByRole("link", { name: "Guidelines" }));
  await act(async () => pending.resolve(jsonResponse({ detail: "Expired response" }, 401)));
  expect(screen.getByRole("heading", { name: "Memorial Guidelines" })).toBeVisible();
  expect(localStorage.getItem("ken_admin_token")).toBe("synthetic-admin-token");
  expect(signal?.aborted).toBe(true);
});
