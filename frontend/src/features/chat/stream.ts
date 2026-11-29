import type { ChatStreamEvent } from "./types";
import { isGroundingMode, isRecord, isSourceCard } from "./validation";

export type ChatProgressEvent = Extract<ChatStreamEvent, { type: "status" | "delta" }>;
type FinalEvent = Extract<ChatStreamEvent, { type: "final" }>;
const INVALID_STREAM = "The response stream contained invalid data.";

function parseEvent(line: string): ChatStreamEvent {
  let value: unknown;
  try { value = JSON.parse(line); } catch { throw new Error(INVALID_STREAM); }
  if (!isRecord(value)) throw new Error(INVALID_STREAM);
  switch (value.type) {
    case "status":
    case "error":
      if (typeof value.message === "string") return { type: value.type, message: value.message };
      break;
    case "delta":
      if (typeof value.text === "string") return { type: "delta", text: value.text };
      break;
    case "final":
      if (typeof value.request_id === "string" && value.request_id.trim() && isGroundingMode(value.grounding_mode)
        && Array.isArray(value.sources) && value.sources.every(isSourceCard)) {
        return { type: "final", request_id: value.request_id, grounding_mode: value.grounding_mode, sources: value.sources };
      }
      break;
  }
  throw new Error(INVALID_STREAM);
}

/**
 * Read UTF-8 NDJSON independently of React. Progress is provisional; only a valid
 * terminal final record followed by EOF completes the answer. Cancellation also
 * cancels pending reader reads, even when a producer ignores the fetch signal.
 */
export async function consumeChatStream(
  body: ReadableStream<Uint8Array>, signal: AbortSignal,
  onProgress: (event: ChatProgressEvent) => void | Promise<void>,
): Promise<FinalEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let buffer = "";
  let final: FinalEvent | undefined;
  let complete = false;
  function cancelReader() { void reader.cancel().catch(() => { /* already closed or failed */ }); }
  signal.addEventListener("abort", cancelReader, { once: true });

  async function processLine(line: string) {
    signal.throwIfAborted();
    if (!line.trim()) return;
    if (final) throw new Error(INVALID_STREAM);
    const event = parseEvent(line);
    if (event.type === "error") throw new Error(event.message || "The memory guide could not answer.");
    if (event.type === "final") final = event;
    else await onProgress(event);
  }

  try {
    signal.throwIfAborted();
    while (true) {
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      try {
        if (value) buffer += decoder.decode(value, { stream: true });
        if (done) buffer += decoder.decode();
      } catch { throw new Error(INVALID_STREAM); }
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) await processLine(line);
      if (done) break;
    }
    await processLine(buffer);
    signal.throwIfAborted();
    if (!final) throw new Error("The response stream ended before the answer was finalized.");
    complete = true;
    return final;
  } finally {
    signal.removeEventListener("abort", cancelReader);
    if (!complete) cancelReader();
    reader.releaseLock();
  }
}
