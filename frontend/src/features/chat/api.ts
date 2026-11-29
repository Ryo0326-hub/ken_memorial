import { requestJson, requestResponse, requestVoid } from "@/lib/http";
import type { ChatConfig, ChatMessageRequest, FeedbackRequest } from "./types";

export function getChatConfig(signal?: AbortSignal): Promise<ChatConfig> {
  return requestJson("/api/ai-chat/config", { signal, fallback: "Unable to load the memory guide." });
}

/** Pass the raw response to the existing incremental decoder; never decode NDJSON as JSON. */
export function streamChatMessage(payload: ChatMessageRequest, signal: AbortSignal): Promise<Response> {
  return requestResponse("/api/ai-chat/messages/stream", {
    method: "POST", headers: { Accept: "application/x-ndjson" }, json: payload, signal,
    fallback: "The memory guide could not answer.",
  });
}

export function submitChatFeedback(payload: FeedbackRequest): Promise<void> {
  return requestVoid("/api/ai-chat/feedback", {
    method: "POST", json: payload, fallback: "Feedback could not be sent.",
  });
}
