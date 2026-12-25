import { Check } from "lucide-react";
import { NOTE_COLORS, PEN_STYLES, toStickyNoteStyle } from "../noteStyles";
import type { WallNoteColor, WallPenStyle } from "../types";
import { PenIllustration } from "./PenIllustration";

/** Sample the same folded paper used on the wall. Native radios support arrow keys. */
function PaperPicker({ value, onChange }: { value: WallNoteColor; onChange: (color: WallNoteColor) => void }) {
  return (
    <fieldset className="stationery" role="radiogroup" aria-label="Sticky note color">
      <legend>Paper</legend>
      <div className="stationery-options">
        {NOTE_COLORS.map(color => (
          <label key={color.value} title={color.label}>
            <input type="radio" name="paper" value={color.value} aria-label={color.label}
              checked={value === color.value} onChange={() => onChange(color.value)} />
            <span className="paper-sample folded-paper" style={toStickyNoteStyle(color.value)}>
              <Check size={22} aria-hidden="true" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Let the name of each pen double as its handwriting sample. */
function PenPicker({ value, onChange }: { value: WallPenStyle; onChange: (pen: WallPenStyle) => void }) {
  return (
    <fieldset className="stationery" role="radiogroup" aria-label="Pen style">
      <legend>Pen</legend>
      <div className="stationery-options">
        {PEN_STYLES.map(pen => (
          <label key={pen.value}>
            <input type="radio" name="pen" value={pen.value} checked={value === pen.value}
              onChange={() => onChange(pen.value)} />
            <span className={"pen-sample " + pen.className}>
              <PenIllustration pen={pen.value} />
              {pen.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Keep the draft as the single source of truth for both stationery choices. */
export function NoteStylePicker({ color, penStyle, onColor, onPen }: {
  color: WallNoteColor; penStyle: WallPenStyle;
  onColor: (color: WallNoteColor) => void; onPen: (pen: WallPenStyle) => void;
}) {
  return (
    <div className="style-picker-row">
      <PaperPicker value={color} onChange={onColor} />
      <PenPicker value={penStyle} onChange={onPen} />
    </div>
  );
}
