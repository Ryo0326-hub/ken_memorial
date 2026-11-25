import type { FormEvent } from "react";
import { ParticleButton } from "@/components/ui/particle-button";

export function ChatComposer({ draft, setDraft, maxCharacters, sending, sendMessage, cancel }: {
  draft: string; setDraft: (draft: string) => void; maxCharacters: number; sending: boolean;
  sendMessage: (message: string) => Promise<void>; cancel: () => void;
}) {
  const remaining = maxCharacters - draft.length;
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(draft);
  }
  return (
    <form className="chat-composer" onSubmit={handleSubmit}>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        maxLength={maxCharacters}
        placeholder="Ask something about Ken..."
        aria-label="Ask the AI memory guide about Ken"
        rows={3}
      />
      <div className="chat-composer-actions">
        <span className={remaining <= 120 ? "character-count near-limit" : "character-count"}>{remaining} left</span>
        {sending ? (
          <ParticleButton
            type="button"
            variant="soft"
            className="action-button action-button--cancel chat-cancel-button"
            onClick={cancel}
            icon={<img src="/action-icons/chat-cancel.png" alt="" className="action-button__icon" />}
          >
            Cancel
          </ParticleButton>
        ) : null}
        <ParticleButton
          type="submit"
          disabled={sending || !draft.trim()}
          className="action-button action-button--submit chat-send-button"
          aria-label="Send message"
          title="Send message"
          icon={
            <img
              src="/action-icons/chat-send.png"
              alt=""
              className="action-button__icon action-button__icon--submit chat-send-icon"
            />
          }
        >
          Send
        </ParticleButton>
      </div>
    </form>
  );
}
