import { ParticleButton } from "@/components/ui/particle-button";
import { ChatLoadingIndicator } from "@/features/chat/components/ChatLoadingIndicator";
import { ChatNotice } from "@/features/chat/components/ChatNotice";
import { ChatTranscript } from "@/features/chat/components/ChatTranscript";
import { ChatComposer } from "@/features/chat/components/ChatComposer";
import { ChatReport } from "@/features/chat/components/ChatReport";
import { useKenChat } from "@/features/chat/useKenChat";

export function KenChatPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { config, turns, draft, setDraft, acknowledged, loading, sending, streamStatus, error, retryMessage,
    feedbackSent, isRatingPending, isReportPending, reportRequestId, reportComment, setReportComment, attachExchange, setAttachExchange, lastAssistant,
    acceptNotice, startOver, cancel, sendMessage, sendFeedback, openReport, closeReport } = useKenChat();

  return (
    <section className="content-panel reveal chat-page">
      <div className="chat-heading">
        <h1 className="chat-title">Ask About Ken</h1>
        <ParticleButton
          type="button"
          variant="soft"
          className="action-button action-button--start-over chat-start-over"
          onClick={startOver}
          icon={<img src="/action-icons/start-over.png" alt="" className="action-button__icon" />}
        >
          Start over
        </ParticleButton>
      </div>

      {loading ? (
        <p className="chat-connection-status" role="status" aria-live="polite">
          <ChatLoadingIndicator label="Connecting to the memory guide" />
        </p>
      ) : null}

      {!acknowledged && config ? (
        <ChatNotice notice={config.notice} acceptNotice={acceptNotice} onNavigate={onNavigate} />
      ) : null}

      {turns.length > 0 ? (
        <ChatTranscript turns={turns} streamStatus={streamStatus} feedbackSent={feedbackSent} isRatingPending={isRatingPending} sendFeedback={sendFeedback} />
      ) : null}

      {error ? <p className="status error">{error}</p> : null}
      {retryMessage ? <button className="how-link" type="button" onClick={() => void sendMessage(retryMessage)}>Try that message again</button> : null}

      {acknowledged ? (
        <>
          {!config?.enabled ? (
            <div className="chat-resting" role="status">
              <h2>The memory guide is resting right now.</h2>
              <p>The Ken Profile is still under review or the feature is switched off. Please visit the tribute wall.</p>
              <ParticleButton
                type="button"
                variant="soft"
                className="action-button"
                showIcon={false}
                onClick={() => onNavigate("/")}
              >
                Visit tribute wall
              </ParticleButton>
            </div>
          ) : (
            <>
              <div className="chat-context-row chat-context-row--guide">
                <button className="how-link" type="button" onClick={() => onNavigate("/guidelines")}>How this works</button>
              </div>

              {turns.length === 0 ? (
                <div className="starter-prompts" aria-label="Conversation starters">
                  {config.starter_prompts.map((prompt) => (
                    <button key={prompt} type="button" onClick={() => setDraft(prompt)}>{prompt}</button>
                  ))}
                </div>
              ) : null}

              <ChatComposer draft={draft} setDraft={setDraft} maxCharacters={config.max_message_characters}
                sending={sending} sendMessage={sendMessage} cancel={cancel} />

              {lastAssistant?.request_id ? (
                <ChatReport open={reportRequestId === lastAssistant.request_id} sending={isReportPending(lastAssistant.request_id)} reportComment={reportComment} setReportComment={setReportComment}
                  attachExchange={attachExchange} setAttachExchange={setAttachExchange}
                  onOpen={() => openReport(lastAssistant.request_id!)} onSend={() => void sendFeedback(lastAssistant, "inappropriate", true)} onClose={closeReport} />
              ) : null}
            </>
          )}
        </>
      ) : null}
    </section>
  );
}
