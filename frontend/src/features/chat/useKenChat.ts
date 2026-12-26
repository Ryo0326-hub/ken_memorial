import { useEffect, useMemo, useRef, useState } from "react";
import { getChatConfig, streamChatMessage, submitChatFeedback } from "./api";
import { clearHistory, getSessionId, makeId, readTurns, saveTurns } from "./history";
import { nextStarterPrompts } from "./starterPrompts";
import { consumeChatStream } from "./stream";
import type { ChatConfig, ChatTurn, FeedbackRating } from "./types";

const WORD_REVEAL_DELAY_MS = 32;
type ActiveRequest = {
  controller: AbortController;
  reveal: AbortController;
  assistantId: string;
  userId: string;
  message: string;
};

/** Background tabs may throttle timers. Skipping a reveal must never abort the stream. */
function waitForWordReveal(signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const timeout = window.setTimeout(finish, WORD_REVEAL_DELAY_MS);
    function finish() {
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", finish);
      resolve();
    }
    signal.addEventListener("abort", finish, { once: true });
  });
}

/** Own conversation state, cancellation and feedback. No component markup. */
export function useKenChat(pageActive: boolean) {
  const [config, setConfig] = useState<ChatConfig | null>(null);
  const [starters, setStarters] = useState<string[]>([]);
  const [turns, setTurns] = useState<ChatTurn[]>(readTurns);
  const [draft, setDraft] = useState("");
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState("");
  const [error, setError] = useState("");
  const [retryMessage, setRetryMessage] = useState("");
  const [feedbackSent, setFeedbackSent] = useState<Record<string, FeedbackRating>>({});
  const [reportRequestId, setReportRequestId] = useState<string | null>(null);
  const [reportComment, setReportComment] = useState("");
  const [attachExchange, setAttachExchange] = useState(false);
  const active = useRef<ActiveRequest | null>(null);
  const generation = useRef(0);
  const reportRevision = useRef(0);
  const pendingFeedback = useRef(new Set<string>());
  const [pendingFeedbackState, setPendingFeedbackState] = useState<ReadonlySet<string>>(() => new Set());
  const isRatingPending = (id: string) => pendingFeedbackState.has(`rating:${id}`);
  const isReportPending = (id: string) => pendingFeedbackState.has(`report:${id}`);

  // Only draw on entry to an empty guide. Typing never reshuffles the buttons.
  const showStarters = pageActive && config?.enabled && turns.length === 0;
  useEffect(() => {
    if (showStarters && config) setStarters(nextStarterPrompts(config.starter_prompts));
  }, [showStarters, config]);

  useEffect(() => {
    function skipBackgroundAnimation() {
      if (!pageActive || document.hidden) active.current?.reveal.abort();
    }
    skipBackgroundAnimation();
    document.addEventListener("visibilitychange", skipBackgroundAnimation);
    return () => document.removeEventListener("visibilitychange", skipBackgroundAnimation);
  }, [pageActive]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadConfig() {
      try {
        setLoading(true);
        setError("");
        const loaded = await getChatConfig(controller.signal);
        if (controller.signal.aborted) return;
        setConfig(loaded);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Unable to load the memory guide.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadConfig();
    return () => {
      controller.abort();
      generation.current++;
      const request = active.current;
      active.current = null;
      request?.controller.abort();
      pendingFeedback.current.clear();
    };
  }, [connectionAttempt]);

  function reconnect() {
    setConnectionAttempt(attempt => attempt + 1);
  }

  // A failed or cancelled exchange must never become context for the next question.
  useEffect(() => {
    if (!sending) saveTurns(turns);
  }, [turns, sending]);

  function closeReport() {
    reportRevision.current++;
    setReportRequestId(null);
    setReportComment("");
    setAttachExchange(false);
  }
  function openReport(requestId: string) {
    if (reportRequestId === requestId) return;
    closeReport();
    setReportRequestId(requestId);
  }

  function discardExchange(request: ActiveRequest) {
    setTurns(current => current.filter(turn => turn.id !== request.assistantId && turn.id !== request.userId));
    setDraft(current => current || request.message);
  }

  function cancel() {
    const request = active.current;
    if (!request) return;
    // Invalidate first. A late catch/finally must not clear a newer request.
    active.current = null;
    request.controller.abort();
    discardExchange(request);
    setSending(false);
    setStreamStatus("");
  }

  /** Reset the conversation, or refresh the suggestions if it is already empty. */
  function startOver() {
    if (showStarters && config) setStarters(nextStarterPrompts(config.starter_prompts));
    generation.current++;
    cancel();
    pendingFeedback.current.clear();
    setPendingFeedbackState(new Set());
    setFeedbackSent({});
    setTurns([]);
    setDraft("");
    setError("");
    setRetryMessage("");
    closeReport();
    clearHistory();
  }

  async function sendMessage(rawMessage: string) {
    const message = rawMessage.trim();
    if (!message || active.current || !config?.enabled) return;
    const request: ActiveRequest = {
      controller: new AbortController(), reveal: new AbortController(),
      assistantId: makeId(), userId: makeId(), message,
    };
    active.current = request;
    const signal = request.controller.signal;
    const reveal = request.reveal.signal;
    signal.addEventListener("abort", () => request.reveal.abort(), { once: true });
    if (document.hidden || !pageActive || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      request.reveal.abort();
    }
    const isCurrent = () => active.current === request && !signal.aborted;
    const history = turns.filter(turn => !turn.pending).slice(-8).map(({ role, content }) => ({ role, content }));
    setTurns(current => [...current, { id: request.userId, role: "user", content: message },
      { id: request.assistantId, role: "assistant", content: "", pending: true }]);
    setDraft(current => current.trim() === message ? "" : current);
    setError("");
    setRetryMessage("");
    setSending(true);
    setStreamStatus("");
    try {
      const response = await streamChatMessage({ session_id: getSessionId(), message, history }, signal);
      if (!isCurrent()) return;
      if (!response.body) throw new Error("The browser could not open the response stream.");
      const final = await consumeChatStream(response.body, signal, async event => {
        if (!isCurrent()) return;
        if (event.type === "status") { setStreamStatus(event.message); return; }
        setStreamStatus("");
        setTurns(current => current.map(turn => turn.id === request.assistantId ? { ...turn, content: turn.content + event.text } : turn));
        if (!reveal.aborted) await waitForWordReveal(reveal);
      });
      if (!isCurrent()) return;
      setTurns(current => current.map(turn => turn.id === request.assistantId ? {
        ...turn, pending: false, request_id: final.request_id, grounding_mode: final.grounding_mode, sources: final.sources,
      } : turn));
    } catch (failure) {
      if (!isCurrent()) return;
      discardExchange(request);
      if (!(failure instanceof Error && failure.name === "AbortError")) {
        setError(failure instanceof Error ? failure.message : "The memory guide could not answer.");
        setRetryMessage(message);
      }
    } finally {
      if (active.current === request) {
        active.current = null;
        setStreamStatus("");
        setSending(false);
      }
    }
  }

  async function sendFeedback(turn: ChatTurn, rating: FeedbackRating, report = false) {
    const requestId = turn.request_id;
    if (!requestId) return;
    // A quick rating and an explicit report are independent server submissions.
    const key = `${report ? "report" : "rating"}:${requestId}`;
    if (pendingFeedback.current.has(key)) return;
    pendingFeedback.current.add(key);
    setPendingFeedbackState(new Set(pendingFeedback.current));
    const epoch = generation.current;
    const revision = reportRevision.current;
    const includeExchange = report && attachExchange;
    const turnIndex = turns.findIndex(item => item.id === turn.id);
    const precedingUser = [...turns.slice(0, turnIndex)].reverse().find(item => item.role === "user");
    try {
      await submitChatFeedback({
        request_id: requestId, rating, comment: report ? reportComment.trim() || null : null,
        attach_exchange: includeExchange,
        reported_exchange: includeExchange && precedingUser ? { user_message: precedingUser.content, assistant_message: turn.content } : null,
      });
      if (epoch !== generation.current) return;
      setFeedbackSent(current => ({ ...current, [requestId]: rating }));
      if (report && revision === reportRevision.current) closeReport();
    } catch (failure) {
      if (epoch === generation.current) setError(failure instanceof Error ? failure.message : "Feedback could not be sent.");
    } finally {
      if (epoch === generation.current) {
        pendingFeedback.current.delete(key);
        setPendingFeedbackState(new Set(pendingFeedback.current));
      }
    }
  }

  const lastAssistant = useMemo(() => [...turns].reverse().find(turn => turn.role === "assistant" && turn.request_id), [turns]);
  return { config, starters, turns, draft, setDraft, loading, sending, streamStatus, error, retryMessage,
    feedbackSent, isRatingPending, isReportPending, reportRequestId, reportComment, setReportComment, attachExchange, setAttachExchange, lastAssistant,
    reconnect, startOver, cancel, sendMessage, sendFeedback, openReport, closeReport };
}
