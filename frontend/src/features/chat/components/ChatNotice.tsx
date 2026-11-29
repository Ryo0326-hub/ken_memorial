import { ParticleButton } from "@/components/ui/particle-button";

export function ChatNotice({ notice, acceptNotice, onNavigate }: { notice: string; acceptNotice: () => void; onNavigate: (path: string) => void }) {
  return (
    <div className="chat-notice" role="dialog" aria-labelledby="chat-notice-title">
      <div>
        <div className="chat-notice-title-row">
          <img
            src="/action-icons/notice-alert.png"
            alt=""
            aria-hidden="true"
            className="chat-notice-alert-icon"
          />
          <h2 id="chat-notice-title">Before we begin</h2>
        </div>
        <p>{notice}</p>
        <div className="cta-row">
          <ParticleButton
            type="button"
            variant="soft"
            className="action-button chat-notice-action"
            onClick={acceptNotice}
            icon={<img src="/action-icons/chat-ai.png" alt="" className="action-button__icon" />}
          >
            I understand — ask a question
          </ParticleButton>
          <ParticleButton
            type="button"
            variant="soft"
            className="action-button chat-notice-action"
            onClick={() => onNavigate("/guidelines")}
            icon={<img src="/action-icons/read-how-it-works.png" alt="" className="action-button__icon" />}
          >
            Read how this works
          </ParticleButton>
        </div>
      </div>
    </div>
  );
}
