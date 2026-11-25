import { ParticleButton } from "@/components/ui/particle-button";

/** Attaching conversation text is a distinct explicit checkbox for each report. */
export function ChatReport({ open, reportComment, setReportComment, attachExchange, setAttachExchange, sending, onOpen, onSend, onClose }: {
  open: boolean; sending: boolean; reportComment: string; setReportComment: (comment: string) => void;
  attachExchange: boolean; setAttachExchange: (include: boolean) => void;
  onOpen: () => void; onSend: () => void; onClose: () => void;
}) {
  return (
    <div className="chat-report">
      <button type="button" className="how-link" onClick={onOpen}>Report this conversation</button>
      {open ? (
        <div className="chat-report-box">
          <label>What felt wrong? (optional)<textarea disabled={sending} value={reportComment} onChange={(event) => setReportComment(event.target.value)} maxLength={1000} /></label>
          <label className="checkbox-row"><input type="checkbox" disabled={sending} checked={attachExchange} onChange={(event) => setAttachExchange(event.target.checked)} />Attach the related message and answer to this report. This is optional and requires your permission.</label>
          <div className="cta-row">
            <ParticleButton type="button" size="sm" disabled={sending} onClick={onSend}>{sending ? "Sending report..." : "Send report"}</ParticleButton>
            <ParticleButton
              type="button"
              size="sm"
              variant="soft"
              className="action-button action-button--cancel"
              onClick={onClose}
              icon={<img src="/action-icons/chat-cancel.png" alt="" className="action-button__icon" />}
            >
              Cancel
            </ParticleButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}
