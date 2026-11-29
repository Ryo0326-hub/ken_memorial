export function ChatLoadingIndicator({ label }: { label: string }) {
  return (
    <span className="chat-loading-indicator">
      <span className="chat-loading-trail" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>{label}</span>
    </span>
  );
}
