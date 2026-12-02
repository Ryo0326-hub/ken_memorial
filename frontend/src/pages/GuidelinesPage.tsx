/** Explain how tributes, chat and reports are handled. */

export function GuidelinesPage() {
  return (
    <section className="content-panel reveal guidelines-page">
      <h1>Memorial Guidelines</h1>
      <p className="lede">
        This is a place to remember Ken and share memories with care.
      </p>

      <h2>Sharing a tribute</h2>
      <p>
        Share memories and photos you have permission to post. Leave out private details about
        other people. We review submissions before publishing and may decline or hide posts that
        are harmful or invade someone’s privacy.
      </p>

      <h2>Names and privacy</h2>
      <p>
        Published tributes are public. You can use a display name or post as Anonymous.
        Administrators can review submissions, and details in a message or photo may still identify you.
        Contact Ryo, the site administrator, to request a correction, removal, or withdrawal of AI permission.
      </p>

      <h2>Ask About Ken</h2>
      <p>
        This AI guide uses an approved profile and selected memories. Its replies can be wrong
        and do not speak for Ken. Your tribute can be used in chat if you give separate permission
        and it passes review. OpenAI may process approved tribute text, and replies may include short excerpts.
      </p>

      <h2>Chat and reports</h2>
      <p>
        To make a reply, OpenAI may receive your question, up to eight recent chat messages, and
        relevant approved material. Keep private details out of chat. Chat history is kept in your
        browser tab. The site saves reports for review and includes the exchange only if you attach it.
      </p>
    </section>
  );
}
