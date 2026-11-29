/** HTTP and NDJSON contracts of app/schemas/chat.py and the chat route. */
export type GroundingMode = "profile" | "memory" | "mixed" | "uncertain" | "safety";
export type FeedbackRating = "helpful" | "inaccurate" | "inappropriate" | "too_personal";
export type ChatConfig = {
  enabled: boolean;
  persona_version: number | null;
  notice_version: string;
  notice: string;
  starter_prompts: string[];
  max_message_characters: number;
};
export type SourceCard = {
  tribute_id: string;
  title: string;
  author_label: string;
  snippet: string;
};
export type ChatMessageRequest = {
  session_id: string;
  message: string;
  history: { role: "user" | "assistant"; content: string }[];
};
export type FeedbackRequest = {
  request_id: string;
  rating: FeedbackRating;
  comment: string | null;
  attach_exchange: boolean;
  reported_exchange: { user_message: string; assistant_message: string } | null;
};
export type ChatStreamEvent =
  | { type: "status"; message: string }
  | { type: "delta"; text: string }
  | { type: "final"; request_id: string; grounding_mode: GroundingMode; sources: SourceCard[] }
  | { type: "error"; message: string };

/** UI-only turn; a pending assistant is never persisted as a completed answer. */
export type ChatTurn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  pending?: boolean;
  request_id?: string;
  grounding_mode?: GroundingMode;
  sources?: SourceCard[];
};
