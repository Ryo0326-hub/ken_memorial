/** Show a sticky note filling with ink alongside the current loading status. */
export function ChatLoadingIndicator({ label }: { label: string }) {
  return (
    <span className="chat-loading-indicator">
      <span className="chat-loading-note note-mint" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>{label}</span>
    </span>
  );
}
