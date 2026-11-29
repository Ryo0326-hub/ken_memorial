/** Static explanation of the memorial guide and its consent policy. */

export function GuidelinesPage() {
  return (
    <section className="content-panel reveal">
      <h2>How Ask About Ken works</h2>
      <p className="lede">
        Ask About Ken is an AI-assisted memorial guide. It answers questions about Ken, but it is
        not Ken and is not a way to communicate with him.
      </p>
      <h3>What this is</h3>
      <ul className="guide-list">
        <li>A warm, third-person guide for learning about Ken from approved sources.</li>
        <li>It may be mistaken and cannot know Ken's private thoughts or present-day views.</li>
      </ul>
      <h3>How answers are made</h3>
      <ul className="guide-list">
        <li>Replies use a Ryo-approved Ken Profile and selected, consented tribute memories.</li>
        <li>Every reply shows whether it used the profile, shared memories, both, or insufficient information.</li>
        <li>Individual stories are presented as recollections, and the guide says when sources are missing or differ.</li>
      </ul>
      <h3>What it will not do</h3>
      <ul className="guide-list">
        <li>It will not imitate Ken, create a message from him, or predict what he would think today.</li>
        <li>It will not claim afterlife contact, reveal private sources, or browse the web for information about Ken.</li>
        <li>A memory typed into chat is not treated as verified; please submit it through the tribute form instead.</li>
      </ul>
      <h3>Privacy and consent</h3>
      <ul className="guide-list">
        <li>Your question and up to eight recent turns, filtered profile information, and retrieved sanitized excerpts are sent to OpenAI to create a reply. Photos are not used.</li>
        <li>The app uses <code>store=false</code> and does not save routine chat transcripts. A reported exchange is stored only when you explicitly choose to attach it.</li>
        <li>Allowing a tribute to support answers is optional and separate from publishing it. Contributors can ask Ryo to stop AI use later.</li>
      </ul>
    </section>
  );
}
