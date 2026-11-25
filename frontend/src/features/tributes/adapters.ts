import type { PublicTributeDto, TributePayload, WallNoteColor, WallPenStyle, WallStyle, WallTribute } from "./types";

/** Normalize legacy wire aliases once, keeping true memory recollections intact. */
export function normalizeTributePayload<T extends TributePayload<PublicTributeDto>>(tribute: T) {
  const { type, paper_theme, decorations, has_image, ...rest } = tribute;
  return {
    ...rest,
    type: type === "birthday" || type === "yearly_letter" ? "message" as const : type,
    paper_theme: paper_theme ?? "plain" as const,
    decorations: Array.isArray(decorations) ? decorations : [],
    has_image: has_image ?? false,
  };
}

/** Match the active wall palette, including historical spellings in local overrides. */
export function normalizeStickyNoteColor(value: string | null | undefined): WallNoteColor {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw.includes("lavender") || raw.includes("lavendar")) return "lavender";
  if (raw.includes("sky")) return "sky";
  if (raw.includes("mint") || raw.includes("sunshine")) return "mint";
  if (raw.includes("blossom")) return "lavender";
  return "mint";
}

export function normalizePenStyle(value: string | null | undefined): WallPenStyle {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw.includes("marker")) return "marker";
  if (raw.includes("fountain")) return "fountain";
  return "classic";
}

/** ADR 0001: all types use the current message layout, but canonical data is preserved. */
export function toWallTribute(tribute: PublicTributeDto, override?: WallStyle): WallTribute {
  return {
    ...tribute,
    sticky_note_color: override?.sticky_note_color ?? normalizeStickyNoteColor(tribute.sticky_note_color),
    pen_style: override?.pen_style ?? normalizePenStyle(tribute.pen_style),
  };
}
