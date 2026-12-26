import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { KenChatPage } from "./KenChatPage";
import { deferred } from "../test/deferred";
import { chatConfig, jsonResponse, mockApi } from "../test/api";

it("opens directly into chat without requiring or recording an acknowledgement", async () => {
  mockApi(url => url.pathname === "/api/ai-chat/config" ? jsonResponse(chatConfig) : undefined);
  render(<KenChatPage onNavigate={vi.fn()} />);
  expect(screen.getByRole("status")).toHaveTextContent("Connecting to the memory guide");
  expect(await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" })).toBeVisible();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(localStorage.length).toBe(0);
});

it("rotates four distinct questions on a fresh chat and keeps them steady while drafting", async () => {
  const pool = Array.from({ length: 12 }, (_, index) => "Question " + index + "?");
  mockApi(url => url.pathname === "/api/ai-chat/config"
    ? jsonResponse({ ...chatConfig, starter_prompts: [...pool, ...pool] }) : undefined);
  const user = userEvent.setup();
  const view = render(<KenChatPage onNavigate={vi.fn()} />);
  const questions = () => screen.getAllByRole("button", { name: /^Question/ }).map(button => button.textContent);
  await screen.findByRole("textbox");
  const first = questions();
  expect(first).toHaveLength(4);
  expect(new Set(first).size).toBe(4);
  await user.click(screen.getAllByRole("button", { name: /^Question/ })[0]);
  expect(screen.getByRole("textbox")).toHaveValue(first[0]);
  expect(questions()).toEqual(first);
  await user.click(screen.getByRole("button", { name: /Start over/i }));
  const second = questions();
  expect(new Set([...first, ...second]).size).toBe(8);
  view.unmount();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await screen.findByRole("textbox");
  expect(new Set([...second, ...questions()]).size).toBe(8);
});

it("retries a failed request without including the question twice", async () => {
  const attempts: unknown[] = [];
  mockApi((url, init) => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    attempts.push(JSON.parse(String(init.body)));
    if (attempts.length === 1) return jsonResponse({ detail: "Temporary problem" }, 503);
    return new Response('{"type":"delta","text":"A reply"}\n{"type":"final","request_id":"retry-id","grounding_mode":"profile","sources":[]}\n');
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.type(await screen.findByRole("textbox"), "A question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  await user.click(await screen.findByRole("button", { name: "Try that message again" }));
  expect(await screen.findByText("A reply")).toBeVisible();
  expect(attempts[1]).toEqual(attempts[0]);
  expect(screen.getAllByText("A question")).toHaveLength(1);
});

it("shows the resting state instead of accepting questions when disabled", async () => {
  mockApi(url => url.pathname === "/api/ai-chat/config" ? jsonResponse({ ...chatConfig, enabled: false }) : undefined);
  render(<KenChatPage onNavigate={vi.fn()} />);
  expect(await screen.findByRole("heading", { name: /resting right now/ })).toBeVisible();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

it("decodes split NDJSON records, shows sources, and clears session history on start over", async () => {
  const source = { tribute_id: "source-1", title: "Synthetic track memory", author_label: "Anonymous", snippet: "A synthetic memory about track." };
  const events = [
    { type: "status", message: "Preparing" },
    { type: "delta", text: "Ken enjoyed track. " },
    { type: "delta", text: "He liked café conversations." },
    { type: "final", request_id: "request-test-1", grounding_mode: "memory", sources: [source] },
  ];
  const bytes = new TextEncoder().encode(events.map(e => JSON.stringify(e)).join("\n") + "\n");
  mockApi((url, init) => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") {
      const payload = JSON.parse(String(init.body));
      expect(payload.history).toEqual([]);
      expect(payload.message).toBe("What sports did Ken enjoy?");
      return new Response(new ReadableStream({ start(controller) {
        // Deliberately split every byte, including the UTF-8 encoding of é.
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
        controller.close();
      } }), { headers: { "Content-Type": "application/x-ndjson" } });
    }
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.type(await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" }), "What sports did Ken enjoy?");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByText("Based on shared memories")).toBeVisible();
  expect(screen.getByText("Ken enjoyed track. He liked café conversations.")).toBeVisible();
  await user.click(screen.getByText("View shared memory source"));
  expect(screen.getByText("Synthetic track memory")).toBeVisible();
  expect(JSON.parse(sessionStorage.getItem("ken_ask_about_chat_v2") ?? "[]")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: /Start over/i }));
  await waitFor(() => expect(screen.queryByText("Based on shared memories")).not.toBeInTheDocument());
  expect(JSON.parse(sessionStorage.getItem("ken_ask_about_chat_v2") ?? "[]")).toEqual([]);
  expect(sessionStorage.getItem("ken_ask_about_session_id_v2")).toBeNull();
});

it("shows a useful validation error from the streaming endpoint and permits retry", async () => {
  mockApi(url => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") return jsonResponse({ detail: [{ msg: "Test question rejected" }] }, 422);
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.type(await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" }), "A synthetic question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByText("Test question rejected")).toBeVisible();
  expect(screen.getByRole("button", { name: "Try that message again" })).toBeVisible();
});

it("passes a cancellation signal through the chat transport", async () => {
  let signal: AbortSignal | null | undefined;
  mockApi((url, init) => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") {
      signal = init.signal;
      expect(new Headers(init.headers).get("accept")).toBe("application/x-ndjson");
      return new Promise<Response>((_, reject) => signal!.addEventListener("abort", () => reject(new DOMException("Cancelled", "AbortError")), { once: true }));
    }
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.type(await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" }), "A synthetic question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  expect(screen.getByRole("status")).toHaveTextContent("Preparing a reply");
  await user.click(await screen.findByRole("button", { name: "Cancel" }));
  expect(signal?.aborted).toBe(true);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument());
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Try that message again" })).not.toBeInTheDocument();
});

it.each([false, true])("only attaches chat text to a report when explicitly selected (%s)", async attach => {
  sessionStorage.setItem("ken_ask_about_chat_v2", JSON.stringify([
    { id: "user-1", role: "user", content: "Synthetic question" },
    { id: "assistant-1", role: "assistant", content: "Synthetic answer", request_id: "request-1", grounding_mode: "profile" },
  ]));
  let feedback: unknown;
  mockApi((url, init) => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/feedback" && init.method === "POST") {
      feedback = JSON.parse(String(init.body));
      return new Response(null, { status: 204 });
    }
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Report this conversation" }));
  const checkbox = screen.getByRole("checkbox", { name: /Attach the related message/ });
  expect(checkbox).not.toBeChecked();
  if (attach) await user.click(checkbox);
  await user.click(screen.getByRole("button", { name: "Send report" }));
  expect(await screen.findByText("Thank you for the feedback.")).toBeVisible();
  expect(feedback).toEqual({ request_id: "request-1", rating: "inappropriate", comment: null, attach_exchange: attach,
    reported_exchange: attach ? { user_message: "Synthetic question", assistant_message: "Synthetic answer" } : null });
});


it("ignores an old request ending after start over and a new message", async () => {
  const old = deferred<Response>();
  const current = deferred<Response>();
  let calls = 0;
  mockApi(url => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") return ++calls === 1 ? old.promise : current.promise;
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  const composer = await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" });
  await user.type(composer, "Old synthetic question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  await user.click(screen.getByRole("button", { name: "Start over" }));
  await user.type(composer, "New synthetic question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  await act(async () => old.resolve(jsonResponse({ detail: "Old request error" }, 503)));
  expect(screen.queryByText("Old request error")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible();
  expect(screen.queryByText("Old synthetic question")).not.toBeInTheDocument();
  await act(async () => current.resolve(new Response('{"type":"delta","text":"Current synthetic answer"}\n{"type":"final","request_id":"new-id","grounding_mode":"profile","sources":[]}\n')));
  expect(await screen.findByText("Current synthetic answer")).toBeVisible();
  expect(await screen.findByText("Based on Ryo-approved Ken Profile")).toBeVisible();
  expect(sessionStorage.getItem("ken_ask_about_chat_v2")).not.toContain("Old synthetic question");
});

it("does not commit a malformed final record to the transcript", async () => {
  mockApi(url => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") return new Response('{"type":"delta","text":"Incomplete synthetic answer"}\n{"type":"final","request_id":"bad-id"}\n');
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.type(await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" }), "Synthetic question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByText(/response stream contained invalid data/i)).toBeVisible();
  expect(screen.queryByText("Incomplete synthetic answer")).not.toBeInTheDocument();
  expect(sessionStorage.getItem("ken_ask_about_chat_v2")).not.toContain("Incomplete synthetic answer");
});

it("requires fresh attachment consent when reopening a cancelled report", async () => {
  sessionStorage.setItem("ken_ask_about_chat_v2", JSON.stringify([
    { id: "u", role: "user", content: "Synthetic question" },
    { id: "a", role: "assistant", content: "Synthetic answer", request_id: "request-1", grounding_mode: "profile" },
  ]));
  mockApi(url => url.pathname === "/api/ai-chat/config" ? jsonResponse(chatConfig) : undefined);
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Report this conversation" }));
  await user.click(screen.getByRole("checkbox", { name: /Attach the related message/ }));
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("button", { name: "Report this conversation" }));
  expect(screen.getByRole("checkbox", { name: /Attach the related message/ })).not.toBeChecked();
});

it("removes partial text and offers retry when the stream has no final record", async () => {
  mockApi(url => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") return new Response('{"type":"delta","text":"Unfinished synthetic text"}\n');
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.type(await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" }), "Synthetic question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByText(/ended before the answer was finalized/)).toBeVisible();
  expect(screen.queryByText("Unfinished synthetic text")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try that message again" })).toBeVisible();
});

it("does not accidentally submit report comments or text when rating an answer", async () => {
  sessionStorage.setItem("ken_ask_about_chat_v2", JSON.stringify([
    { id: "u", role: "user", content: "Synthetic question" },
    { id: "a", role: "assistant", content: "Synthetic answer", request_id: "request-1", grounding_mode: "profile" },
  ]));
  let payload: unknown;
  mockApi((url, init) => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/feedback") { payload = JSON.parse(String(init.body)); return new Response(null, { status: 204 }); }
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Report this conversation" }));
  await user.type(screen.getByLabelText("What felt wrong? (optional)"), "Unsubmitted synthetic comment");
  await user.click(screen.getByRole("checkbox", { name: /Attach the related message/ }));
  await user.click(screen.getByRole("button", { name: "Helpful" }));
  expect(await screen.findByText("Thank you for the feedback.")).toBeVisible();
  expect(payload).toEqual({ request_id: "request-1", rating: "helpful", comment: null, attach_exchange: false, reported_exchange: null });
});

it("does not let late feedback completion close a report in the new conversation", async () => {
  sessionStorage.setItem("ken_ask_about_chat_v2", JSON.stringify([
    { id: "u", role: "user", content: "Synthetic question" },
    { id: "a", role: "assistant", content: "Synthetic answer", request_id: "old-request", grounding_mode: "profile" },
  ]));
  const pending = deferred<Response>();
  mockApi(url => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/feedback") return pending.promise;
    if (url.pathname === "/api/ai-chat/messages/stream") return new Response('{"type":"delta","text":"New synthetic answer"}\n{"type":"final","request_id":"new-request","grounding_mode":"profile","sources":[]}\n');
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Report this conversation" }));
  await user.click(screen.getByRole("button", { name: "Send report" }));
  await user.click(screen.getByRole("button", { name: "Start over" }));
  await user.type(screen.getByRole("textbox", { name: "Ask the AI memory guide about Ken" }), "New synthetic question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  await user.click(await screen.findByRole("button", { name: "Report this conversation" }));
  await user.type(screen.getByLabelText("What felt wrong? (optional)"), "Keep this new draft");
  await act(async () => pending.resolve(new Response(null, { status: 204 })));
  expect(screen.getByLabelText("What felt wrong? (optional)")).toHaveValue("Keep this new draft");
  expect(screen.queryByText("Thank you for the feedback.")).not.toBeInTheDocument();
});

it.each([false, true])("preserves word reveal pacing according to reduced motion (%s)", async reducedMotion => {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({
    matches: reducedMotion && query.includes("prefers-reduced-motion"), media: query,
    onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  })));
  const timer = vi.spyOn(window, "setTimeout");
  mockApi(url => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") return new Response('{"type":"delta","text":"Synthetic "}\n{"type":"delta","text":"answer"}\n{"type":"final","request_id":"motion-test","grounding_mode":"profile","sources":[]}\n');
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.type(await screen.findByRole("textbox", { name: "Ask the AI memory guide about Ken" }), "Synthetic question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  expect(await screen.findByText("Based on Ryo-approved Ken Profile")).toBeVisible();
  expect(screen.getByText("Synthetic answer")).toBeVisible();
  expect(timer.mock.calls.filter(call => call[1] === 32)).toHaveLength(reducedMotion ? 0 : 2);
});

it("allows a distinct report while a rating is pending and keeps the report draft until its own completion", async () => {
  sessionStorage.setItem("ken_ask_about_chat_v2", JSON.stringify([
    { id: "u", role: "user", content: "Synthetic question" },
    { id: "a", role: "assistant", content: "Synthetic answer", request_id: "request-1", grounding_mode: "profile" },
  ]));
  const rating = deferred<Response>();
  const report = deferred<Response>();
  const payloads: Record<string, unknown>[] = [];
  mockApi((url, init) => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/feedback") {
      const payload = JSON.parse(String(init.body));
      payloads.push(payload);
      return payload.rating === "helpful" ? rating.promise : report.promise;
    }
  });
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Helpful" }));
  await user.click(screen.getByRole("button", { name: "Report this conversation" }));
  await user.type(screen.getByLabelText("What felt wrong? (optional)"), "Synthetic report comment");
  await user.click(screen.getByRole("checkbox", { name: /Attach the related message/ }));
  await user.click(screen.getByRole("button", { name: "Send report" }));
  expect(payloads).toHaveLength(2);
  expect(payloads[1]).toMatchObject({ rating: "inappropriate", comment: "Synthetic report comment", attach_exchange: true });
  expect(screen.getByRole("button", { name: "Sending report..." })).toBeDisabled();
  await act(async () => rating.resolve(new Response(null, { status: 204 })));
  expect(screen.getByLabelText("What felt wrong? (optional)")).toHaveValue("Synthetic report comment");
  await act(async () => report.resolve(new Response(null, { status: 204 })));
  expect(screen.queryByLabelText("What felt wrong? (optional)")).not.toBeInTheDocument();
});


it("does not reset the current report draft when its open button is clicked again", async () => {
  sessionStorage.setItem("ken_ask_about_chat_v2", JSON.stringify([
    { id: "u", role: "user", content: "Synthetic question" },
    { id: "a", role: "assistant", content: "Synthetic answer", request_id: "request-1", grounding_mode: "profile" },
  ]));
  mockApi(url => url.pathname === "/api/ai-chat/config" ? jsonResponse(chatConfig) : undefined);
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.click(await screen.findByRole("button", { name: "Report this conversation" }));
  await user.type(screen.getByLabelText("What felt wrong? (optional)"), "Synthetic draft");
  await user.click(screen.getByRole("checkbox", { name: /Attach the related message/ }));
  await user.click(screen.getByRole("button", { name: "Report this conversation" }));
  expect(screen.getByLabelText("What felt wrong? (optional)")).toHaveValue("Synthetic draft");
  expect(screen.getByRole("checkbox", { name: /Attach the related message/ })).toBeChecked();
});

it("finishes the stream without a browser timer when the tab becomes hidden mid-reveal", async () => {
  const user = userEvent.setup();
  const response = deferred<Response>();
  mockApi(url => {
    if (url.pathname === "/api/ai-chat/config") return jsonResponse(chatConfig);
    if (url.pathname === "/api/ai-chat/messages/stream") return response.promise;
  });
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  render(<KenChatPage onNavigate={vi.fn()} />);
  await user.type(await screen.findByRole("textbox"), "A question");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  vi.useFakeTimers();
  try {
    await act(async () => response.resolve(new Response([
      JSON.stringify({ type: "delta", text: "First " }),
      JSON.stringify({ type: "delta", text: "second" }),
      JSON.stringify({ type: "final", request_id: "hidden-id", grounding_mode: "profile", sources: [] }),
    ].join("\n"))));
    expect(screen.getByText("First")).toBeVisible();
    hidden.mockReturnValue(true);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(sessionStorage.getItem("ken_ask_about_chat_v2")).toContain("hidden-id");
    hidden.mockReturnValue(false);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(screen.getByText("First second")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
    hidden.mockRestore();
  }
});
