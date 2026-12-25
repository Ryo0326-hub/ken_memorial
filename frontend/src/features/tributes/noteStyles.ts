import type { CSSProperties } from "react";
import type { WallNoteColor, WallPenStyle } from "./types";

/** Current message-wall palette; historical wire values are adapted before rendering. */
export const NOTE_COLORS: Array<{ value: WallNoteColor; label: string; className: string }> = [
  { value: "sky", label: "Sky", className: "note-sky" },
  { value: "mint", label: "Mint", className: "note-mint" },
  { value: "lavender", label: "Lavender", className: "note-lavender" }
];
export const LOADING_TRIBUTE_PLACEHOLDERS: WallNoteColor[] = ["mint", "sky", "lavender", "mint", "sky", "lavender"];
export const PEN_STYLES: Array<{ value: WallPenStyle; label: string; className: string }> = [
  { value: "classic", label: "Classic Pen", className: "pen-classic" },
  { value: "marker", label: "Marker", className: "pen-marker" },
  { value: "fountain", label: "Fountain Pen", className: "pen-fountain" }
];

/** Share the selected paper gradient across the picker, draft, wall and reader. */
export function toStickyNoteStyle(value: WallNoteColor): CSSProperties {
  if (value === "sky") {
    return {
      "--note-top": "#d3eff7",
      "--note-bottom": "#acd7e5"
    } as CSSProperties;
  }
  if (value === "lavender") {
    return {
      "--note-top": "#ece4fa",
      "--note-bottom": "#d9cbed"
    } as CSSProperties;
  }
  return {
    "--note-top": "#dff1d4",
    "--note-bottom": "#c7e2b5"
  } as CSSProperties;
}
