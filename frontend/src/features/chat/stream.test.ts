import { expect, it, vi } from "vitest";
import { consumeChatStream } from "./stream";

const final = { type: "final", request_id: "synthetic-request", grounding_mode: "profile", sources: [] };
const encode = (value: string) => new TextEncoder().encode(value);
function body(chunks: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({ start(controller) { for (const chunk of chunks) controller.enqueue(chunk); controller.close(); } });
}

it("handles grouped records, CRLF, a split UTF-8 character and a final line without newline", async () => {
  const bytes = encode('{"type":"status","message":"Preparing"}\r\n\n{"type":"delta","text":"café"}\n' + JSON.stringify(final));
  const split = bytes.findIndex(byte => byte === 0xc3) + 1;
  const progress = vi.fn();
  await expect(consumeChatStream(body([bytes.slice(0, split), bytes.slice(split)]), new AbortController().signal, progress)).resolves.toEqual(final);
  expect(progress.mock.calls.map(call => call[0])).toEqual([{ type: "status", message: "Preparing" }, { type: "delta", text: "café" }]);
});

it.each([
  "not json", 'null', '{"type":"unknown"}', '{"type":"delta","text":3}',
  '{"type":"final","request_id":"x"}',
  JSON.stringify({ ...final, grounding_mode: "unknown" }),
  JSON.stringify({ ...final, sources: [{ tribute_id: "missing-fields" }] }),
  JSON.stringify(final) + '\n' + JSON.stringify(final),
  JSON.stringify(final) + '\n{"type":"delta","text":"late"}',
])("rejects malformed or nonterminal protocol data: %s", async text => {
  await expect(consumeChatStream(body([encode(text)]), new AbortController().signal, vi.fn())).rejects.toThrow("The response stream contained invalid data.");
});

it("rejects an unfinished stream even if answer text was received", async () => {
  await expect(consumeChatStream(body([encode('{"type":"delta","text":"partial"}\n')]), new AbortController().signal, vi.fn())).rejects.toThrow("ended before the answer was finalized");
});

it("propagates a valid server error record", async () => {
  await expect(consumeChatStream(body([encode('{"type":"error","message":"Synthetic failure"}\n')]), new AbortController().signal, vi.fn())).rejects.toThrow("Synthetic failure");
});

it("rejects invalid UTF-8 without exposing the undecoded text", async () => {
  await expect(consumeChatStream(body([new Uint8Array([0xff, 0xfe])]), new AbortController().signal, vi.fn())).rejects.toThrow("contained invalid data");
});

it("cancels a pending read and releases its reader when aborted", async () => {
  const cancel = vi.fn();
  const stream = new ReadableStream<Uint8Array>({ cancel });
  const controller = new AbortController();
  const result = consumeChatStream(stream, controller.signal, vi.fn());
  controller.abort();
  await expect(result).rejects.toMatchObject({ name: "AbortError" });
  expect(cancel).toHaveBeenCalledOnce();
  expect(stream.locked).toBe(false);
});
