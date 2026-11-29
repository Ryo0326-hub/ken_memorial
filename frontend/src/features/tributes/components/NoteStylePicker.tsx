import { NOTE_COLORS, PEN_STYLES } from "../noteStyles";
import type { WallNoteColor, WallPenStyle } from "../types";

/** The form and wall share the same current palette and pen options. */
export function NoteStylePicker({ color, penStyle, onColor, onPen }: {
  color: WallNoteColor; penStyle: WallPenStyle; onColor: (color: WallNoteColor) => void; onPen: (pen: WallPenStyle) => void;
}) {
  return (
    <div className="style-picker-row">
      <div className="style-picker-section">
        <div className="style-picker-head">
          <h3>Pick Your Sticky Note Color</h3>
        </div>
        <div className="note-color-grid" role="radiogroup" aria-label="Sticky note color">
          {NOTE_COLORS.map((noteColor) => (
            <button
              key={noteColor.value}
              type="button"
              className={`note-color-option ${noteColor.className} ${
                color === noteColor.value ? "selected" : ""
              }`}
              onClick={() => onColor(noteColor.value)}
              aria-pressed={color === noteColor.value}
            >
              <span>{noteColor.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="style-picker-section">
        <div className="style-picker-head">
          <h3>Choose Your Pen</h3>
        </div>
        <div className="pen-grid" role="radiogroup" aria-label="Pen style">
          {PEN_STYLES.map((pen) => (
            <button
              key={pen.value}
              type="button"
              className={`pen-option ${pen.className} ${penStyle === pen.value ? "selected" : ""}`}
              onClick={() => onPen(pen.value)}
              aria-pressed={penStyle === pen.value}
            >
              <strong>{pen.label}</strong>
              <span>{pen.preview}</span>
            </button>
          ))}
        </div>
      </div>
    </div>

  );
}
