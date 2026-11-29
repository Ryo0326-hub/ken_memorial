import { Flag, ThumbsDown, ThumbsUp } from "lucide-react";
import type { ChatTurn, FeedbackRating, GroundingMode } from "../types";
import { ChatLoadingIndicator } from "./ChatLoadingIndicator";

const ANSWER_BASIS_LABELS: Record<GroundingMode, string> = {
  profile: "Based on Ryo-approved Ken Profile",
  memory: "Based on shared memories",
  mixed: "Based on Ken Profile and shared memories",
  uncertain: "Not enough approved information",
  safety: "Safety response"
};

/** Show provisional progress, completed answer provenance and per-answer ratings. */
export function ChatTranscript({ turns, streamStatus, feedbackSent, isRatingPending, sendFeedback }: {
  turns: ChatTurn[]; streamStatus: string; feedbackSent: Record<string, FeedbackRating>;
  isRatingPending: (requestId: string) => boolean;
  sendFeedback: (turn: ChatTurn, rating: FeedbackRating) => Promise<void>;
}) {
  return (
    <div className="chat-transcript" aria-live="polite">
      {turns.map((turn) => (
        <article
          key={turn.id}
          className={`chat-message chat-message--${turn.role}${turn.pending ? " chat-message--pending" : ""}`}
        >
          <span className="chat-message-label">{turn.role === "user" ? "You" : "AI memory guide"}</span>
          {turn.content ? <p>{turn.content}</p> : null}
          {turn.pending && !turn.content ? (
            <p className="chat-stream-status" role="status">
              <ChatLoadingIndicator
                label={(streamStatus || "Starting...").replace(/\.{3}$/, "")}
              />
            </p>
          ) : null}
          {turn.role === "assistant" && turn.grounding_mode ? (
            <span className={`chat-answer-basis chat-answer-basis--${turn.grounding_mode}`}>
              {ANSWER_BASIS_LABELS[turn.grounding_mode]}
            </span>
          ) : null}
          {turn.role === "assistant" && turn.sources?.length ? (
            <details className="chat-sources">
              <summary>View shared {turn.sources.length === 1 ? "memory source" : "memory sources"}</summary>
              <div className="chat-source-list">
                {turn.sources.map((source) => (
                  <div className="chat-source-card" key={source.tribute_id}>
                    <strong>{source.title}</strong>
                    <span>Shared by {source.author_label}</span>
                    <p>{source.snippet}</p>
                  </div>
                ))}
              </div>
            </details>
          ) : null}
          {turn.role === "assistant" && turn.request_id ? (
            <div className="chat-feedback-row" aria-label="Rate this answer">
              {feedbackSent[turn.request_id] ? (
                <span>Thank you for the feedback.</span>
              ) : (
                <>
                  <button type="button" disabled={isRatingPending(turn.request_id)} onClick={() => void sendFeedback(turn, "helpful")}><ThumbsUp size={14} /> Helpful</button>
                  <button type="button" disabled={isRatingPending(turn.request_id)} onClick={() => void sendFeedback(turn, "inaccurate")}><ThumbsDown size={14} /> Inaccurate</button>
                  <button type="button" disabled={isRatingPending(turn.request_id)} onClick={() => void sendFeedback(turn, "inappropriate")}><Flag size={14} /> Inappropriate</button>
                  <button type="button" disabled={isRatingPending(turn.request_id)} onClick={() => void sendFeedback(turn, "too_personal")}>Too personal</button>
                </>
              )}
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}
