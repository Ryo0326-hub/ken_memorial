import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { KenChatPage } from "./KenChatPage";
import { chatConfig, jsonResponse, mockApi } from "../test/api";

it("requires the versioned disclosure before exposing the composer", async () => {
  mockApi(url => url.pathname === "/api/ai-chat/config" ? jsonResponse(chatConfig) : undefined);
  const user = userEvent.setup();
  render(<KenChatPage onNavigate={vi.fn()} />);
  expect(await screen.findByRole("dialog", { name: "Before we begin" })).toBeVisible();
  expect(screen.queryByRole("textbox", { name: "Ask the AI memory guide about Ken" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /I understand/ }));
  expect(screen.getByRole("textbox", { name: "Ask the AI memory guide about Ken" })).toBeVisible();
  expect(localStorage.getItem("ken_ask_about_notice_phase0-test-notice")).toBe("accepted");
});

it("shows the resting state instead of accepting questions when disabled", async () => {
  localStorage.setItem("ken_ask_about_notice_phase0-test-notice", "accepted");
  mockApi(url => url.pathname === "/api/ai-chat/config" ? jsonResponse({ ...chatConfig, enabled: false }) : undefined);
  render(<KenChatPage onNavigate={vi.fn()} />);
  expect(await screen.findByRole("heading", { name: /resting right now/ })).toBeVisible();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});

it("decodes split NDJSON records, shows sources, and clears session history on start over", async () => {
  localStorage.setItem("ken_ask_about_notice_phase0-test-notice", "accepted");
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
  localStorage.setItem("ken_ask_about_notice_phase0-test-notice", "accepted");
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
  localStorage.setItem("ken_ask_about_notice_phase0-test-notice", "accepted");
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
  await user.click(await screen.findByRole("button", { name: "Cancel" }));
  expect(signal?.aborted).toBe(true);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument());
  expect(screen.queryByRole("button", { name: "Try that message again" })).not.toBeInTheDocument();
});

it.each([false, true])("only attaches chat text to a report when explicitly selected (%s)", async attach => {
  localStorage.setItem("ken_ask_about_notice_phase0-test-notice", "accepted");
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
