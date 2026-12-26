import { toStickyNoteStyle } from "../noteStyles";
import type { WallNoteColor } from "../types";

/** Reserve the same paper and attachment space as a real note on first load. */
export function LoadingNote({ tone, index }: { tone: WallNoteColor; index: number }) {
  return (
    <article aria-hidden="true" className="tribute-card loading-tribute-card"
      data-attachment={index % 2 === 0 ? "pin-left" : "tape-right"} style={toStickyNoteStyle(tone)}>
      <div className="note-sheet folded-paper">
        <span className="loading-note-line loading-note-line--title" />
        <span className="loading-note-line" />
        <span className="loading-note-line loading-note-line--short" />
        <span className="loading-note-line loading-note-line--meta" />
      </div>
    </article>
  );
}
