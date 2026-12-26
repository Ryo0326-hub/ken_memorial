import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { deferred } from "./test/deferred";
import { adminTribute, chatConfig, jsonResponse, mockApi, publicTribute } from "./test/api";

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
    await user.click(screen.getByRole("radio", { name: "Anonymous" }));
    await waitFor(() => expect(screen.queryByText("Named memory")).not.toBeInTheDocument());
    expect(screen.getByText("A synthetic memory")).toBeInTheDocument();
  });

  it("loads older tributes and resets pagination when changing filters", async () => {
    mockApi(url => {
      if (url.pathname !== "/api/tributes") return;
      const page = Number(url.searchParams.get("page") ?? 1);
      if (url.searchParams.has("anonymous")) {
        expect(page).toBe(1);
        return jsonResponse([]);
      }
      if (page === 2) return jsonResponse([publicTribute({ id: "older", title: "Older message" })]);
      return jsonResponse(Array.from({ length: 20 }, (_, i) => publicTribute({ id: String(i), title: "Note " + i })));
    });
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Load more tributes" }));
    expect(await screen.findByText("Older message")).toBeVisible();
    expect(screen.getByText("Note 0")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Load more tributes" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Anonymous" }));
    expect(await screen.findByText(/No approved tributes/)).toBeVisible();
    expect(screen.queryByText("Older message")).not.toBeInTheDocument();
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
    expect(pens.getByRole("radio", { name: "Classic Pen", checked: true })).toBeVisible();
    await user.click(pens.getByRole("radio", { name: "Marker" }));
    expect(pens.getByRole("radio", { name: "Fountain Pen" })).toBeVisible();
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


it("preserves retired fields when moderating an older tribute, then performs a quick action", async () => {
  localStorage.setItem("ken_admin_token", "synthetic-admin-token");
  window.history.replaceState({}, "", "/admin/tributes");
  let record = adminTribute({ type: "memory_recollection", title: null, relationship_to_ken: "Friend", year_tag: 2024, occasion_date: "2024-01-01", paper_theme: "wildflower_corners",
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
      record = { ...record, moderation_notes: "Synthetic review",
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
  await screen.findByLabelText("Moderation Notes");
  expect(screen.queryAllByLabelText(/Relationship to Ken|Year Tag|Occasion Date|Paper Theme/i)).toHaveLength(0);
  expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
  await user.type(screen.getByLabelText("Moderation Notes"), "Synthetic review");
  await user.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(patch).toEqual({ moderation_notes: "Synthetic review" }));
  expect(patch).not.toHaveProperty("type");
  expect(patch).not.toHaveProperty("sticky_note_color");
  await waitFor(() => expect(screen.getByLabelText("Valid AI consent recorded")).not.toBeChecked());
  await user.click(screen.getByRole("button", { name: "Approve" }));
  expect(await screen.findByText("No tributes found for this status.")).toBeVisible();
});

it.each(["message", "memory_recollection"] as const)("sends only current edits for a %s", async type => {
  localStorage.setItem("ken_admin_token", "synthetic-admin-token");
  window.history.replaceState({}, "", "/admin/tributes");
  const legacy = type === "memory_recollection";
  const photo = { instance_id: "photo", asset: "photo", x: 0.5, y: 0.5, scale: 1, rotation: 0 } as const;
  const flower = { ...photo, instance_id: "flower", asset: "daisy" } as const;
  const record = adminTribute({
    type, title: legacy ? null : "A title", relationship_to_ken: "Friend", year_tag: 2022,
    occasion_date: "2022-01-01", image_data_url: "data:image/png;base64,AA==",
    decorations: legacy ? [photo, flower] : [],
  });
  let patch: unknown;
  mockApi((url, init) => {
    if (url.pathname.startsWith("/api/admin/ai/")) return jsonResponse([]);
    if (url.pathname === "/api/admin/tributes") return jsonResponse([record]);
    if (url.pathname === `/api/admin/tributes/${record.id}` && init.method === "PATCH") {
      patch = JSON.parse(String(init.body));
      return jsonResponse(record);
    }
  });
  const user = userEvent.setup();
  render(<App />);
  const message = await screen.findByLabelText("Message");
  expect(message).toHaveAttribute("maxlength", legacy ? "5000" : "1500");
  expect(screen.queryAllByLabelText(/Relationship to Ken|Year Tag|Occasion Date|Paper Theme/i)).toHaveLength(0);
  if (legacy) await user.click(screen.getByRole("button", { name: "Remove Image" }));
  else await user.clear(screen.getByLabelText("Title"));
  await user.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(patch).toEqual(legacy ? { image_data_url: null, decorations: [flower] } : { title: null }));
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


it("uses quiet paper placeholders only for the first load", async () => {
  const first = deferred<Response>();
  mockApi(url => url.pathname === "/api/tributes" ? first.promise : undefined);
  const { container } = render(<App />);
  const paper = container.querySelector(".loading-tribute-card");
  expect(paper?.querySelector("svg")).toBeNull();
  expect(paper?.querySelectorAll(".loading-note-line")).toHaveLength(4);
  expect(screen.getByText("Loading tributes")).toBeInTheDocument();
  await act(async () => first.resolve(jsonResponse([])));
  expect(paper).not.toBeInTheDocument();
  expect(screen.getByText(/No approved tributes/)).toBeVisible();
});

it("keeps the last settled wall intact while switching filters, including empty results", async () => {
  const named = deferred<Response>();
  const anonymous = deferred<Response>();
  mockApi(url => {
    if (url.pathname !== "/api/tributes") return;
    const filter = url.searchParams.get("anonymous");
    return filter === "false" ? named.promise : filter === "true" ? anonymous.promise : jsonResponse([publicTribute()]);
  });
  const user = userEvent.setup();
  const { container } = render(<App />);
  const note = await screen.findByText("A synthetic memory");
  await user.click(screen.getByRole("radio", { name: "Named" }));
  expect(note).toBeVisible();
  expect(container.querySelector(".tribute-grid")).toHaveAttribute("aria-busy", "true");
  expect(container.querySelector(".loading-tribute-card")).toBeNull();
  expect(screen.queryByText(/No approved tributes/)).toBeNull();
  await act(async () => named.resolve(jsonResponse([])));
  expect(note).not.toBeInTheDocument();
  const empty = screen.getByText(/No approved tributes/);
  await user.click(screen.getByRole("radio", { name: "Anonymous" }));
  expect(empty).toBeVisible();
  expect(container.querySelector(".loading-tribute-card")).toBeNull();
  await act(async () => anonymous.resolve(jsonResponse([publicTribute()])));
  expect(empty).not.toBeInTheDocument();
  expect(screen.getByText("A synthetic memory")).toBeVisible();
  expect(container.querySelector(".tribute-grid")).toHaveAttribute("aria-busy", "false");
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
  await user.click(screen.getByRole("radio", { name: "Anonymous" }));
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
  await user.click((await screen.findAllByRole("button", { name: "Read the full message from Anonymous" }))[0]);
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
  await user.click(screen.getByRole("radio", { name: "Sky" }));
  await user.click(screen.getByRole("radio", { name: /Marker/ }));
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

it("paginates photo-bearing moderation records and returns to page one on filter changes", async () => {
  localStorage.setItem("ken_admin_token", "synthetic-admin-token");
  window.history.replaceState({}, "", "/admin/tributes");
  mockApi(url => {
    if (url.pathname.startsWith("/api/admin/ai/")) return jsonResponse([]);
    if (url.pathname !== "/api/admin/tributes") return;
    const page = url.searchParams.get("page");
    if (url.searchParams.get("status") === "approved") {
      expect(page).toBe("1");
      return jsonResponse([adminTribute({ title: "Approved record", status: "approved" })]);
    }
    if (page === "2") return jsonResponse([adminTribute({ title: "Older record" })]);
    return jsonResponse(Array.from({ length: 10 }, (_, i) => adminTribute({ id: String(i), title: "Pending " + i })));
  });
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Next" }));
  expect(await screen.findByDisplayValue("Older record")).toBeVisible();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  await user.selectOptions(screen.getByLabelText(/^Status$/), "approved");
  expect(await screen.findByDisplayValue("Approved record")).toBeVisible();
});

it("opens the grey chat link and recovers from a failed connection with browser storage blocked", async () => {
  const denied = () => { throw new DOMException("Storage blocked", "SecurityError"); };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(denied);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(denied);
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(denied);
  let attempts = 0;
  mockApi(url => {
    if (url.pathname === "/api/tributes") return jsonResponse([]);
    if (url.pathname === "/api/ai-chat/config") {
      return ++attempts === 1 ? jsonResponse({ detail: "Unavailable" }, 503) : jsonResponse(chatConfig);
    }
  });
  try {
    const user = userEvent.setup();
    render(<App />);
    const link = screen.getByRole("link", { name: "Ask About Ken" });
    expect(link.querySelector("svg")).toHaveAttribute("stroke", "#737373");
    await user.click(link);
    await user.click(await screen.findByRole("button", { name: "Try connecting again" }));
    expect(await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" })).toBeVisible();
    expect(screen.queryByText("Unavailable")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Start over" }));
  } finally {
    vi.restoreAllMocks();
  }
});

it("keeps the same reply running across navigation and saves it while another page is open", async () => {
  window.history.replaceState({}, "", "/chat");
  const response = deferred<Response>();
  let signal: AbortSignal | null | undefined;
  let sends = 0;
  mockApi((url, init) => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") {
      signal = init.signal;
      sends++;
      return response.promise;
    }
  });
  const user = userEvent.setup();
  render(<App />);
  await user.type(await screen.findByRole("textbox"), "A question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  await user.click(screen.getByRole("link", { name: "Guidelines" }));
  expect(signal?.aborted).toBe(false);
  expect(screen.queryByText("A question")).not.toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Ask About Ken" }));
  expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible();
  await user.click(screen.getByRole("link", { name: "Send Message" }));
  await act(async () => response.resolve(new Response([
    JSON.stringify({ type: "delta", text: "Background answer" }),
    JSON.stringify({ type: "final", request_id: "background-id", grounding_mode: "profile", sources: [] }),
  ].join("\n"))));
  await waitFor(() => expect(sessionStorage.getItem("ken_ask_about_chat_v2")).toContain("background-id"));
  expect(screen.queryByText("Background answer")).not.toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Ask About Ken" }));
  expect(screen.getByText("Background answer")).toBeVisible();
  expect(screen.getByText("Based on Ryo-approved Ken Profile")).toBeVisible();
  expect(sends).toBe(1);
});
