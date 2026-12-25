import type { ChatTurn } from "./types";
import { isGroundingMode, isRecord, isSourceCard } from "./validation";

const SESSION_KEY = "ken_ask_about_chat_v2";
const SESSION_ID_KEY = "ken_ask_about_session_id_v2";
const HISTORY_LIMIT = 24;

export function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

let inMemorySessionId: string | undefined;

export function getSessionId() {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing) return existing;
    const created = makeId();
    sessionStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return inMemorySessionId ??= makeId();
  }
}

function isStoredTurn(value: unknown): value is ChatTurn {
  return isRecord(value) && typeof value.id === "string" && (value.role === "user" || value.role === "assistant")
    && typeof value.content === "string" && !!value.content.trim() && !value.pending
    && (value.request_id === undefined || typeof value.request_id === "string")
    && (value.grounding_mode === undefined || isGroundingMode(value.grounding_mode))
    && (value.sources === undefined || (Array.isArray(value.sources) && value.sources.every(isSourceCard)));
}

/** Retain the existing session-only history and discard invalid or unfinished turns. */
export function readTurns(): ChatTurn[] {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isStoredTurn).slice(-HISTORY_LIMIT) : [];
  } catch { return []; }
}

export function saveTurns(turns: ChatTurn[]) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(turns.filter(turn => !turn.pending && turn.content.trim()).slice(-HISTORY_LIMIT)));
  } catch { /* A storage quota or blocked storage must not crash the conversation. */ }
}

export function clearHistory() {
  inMemorySessionId = undefined;
  try {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_ID_KEY);
  } catch { /* Chat remains usable when the browser blocks storage. */ }
}
