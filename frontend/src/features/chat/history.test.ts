import { expect, it } from "vitest";
import { readTurns, saveTurns, getSessionId, clearHistory } from "./history";
import type { ChatTurn } from "./types";

it("limits tab history to 24 completed turns and never persists pending answer text", () => {
  const completed: ChatTurn[] = Array.from({ length: 30 }, (_, index) => ({ id: `turn-${index}`, role: "user", content: `Synthetic turn ${index}` }));
  saveTurns([...completed, { id: "pending", role: "assistant", content: "Unfinished synthetic answer", pending: true }]);
  expect(readTurns()).toEqual(completed.slice(-24));
  expect(sessionStorage.getItem("ken_ask_about_chat_v2")).not.toContain("Unfinished synthetic answer");
  expect(localStorage.length).toBe(0);
});

it("ignores malformed stored records without dropping valid neighboring history", () => {
  const valid = { id: "user", role: "user", content: "Synthetic question" };
  sessionStorage.setItem("ken_ask_about_chat_v2", JSON.stringify([null, valid,
    { id: "bad", role: "assistant", content: "Synthetic invalid answer", sources: [null] },
    { id: "pending", role: "assistant", content: "Synthetic partial", pending: true },
  ]));
  expect(readTurns()).toEqual([valid]);
  const firstId = getSessionId();
  expect(getSessionId()).toBe(firstId);
  clearHistory();
  expect(readTurns()).toEqual([]);
  expect(sessionStorage.getItem("ken_ask_about_session_id_v2")).toBeNull();
  expect(getSessionId()).not.toBe(firstId);
});
