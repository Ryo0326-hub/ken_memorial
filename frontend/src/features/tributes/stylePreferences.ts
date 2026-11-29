import { normalizePenStyle, normalizeStickyNoteColor } from "./adapters";
import type { WallNoteColor, WallPenStyle, WallStyle } from "./types";

const TRIBUTE_STYLE_OVERRIDES_KEY = "ken_tribute_style_overrides";
type TributeStyleOverrides = Record<string, WallStyle>;

/** Read only display preferences, including historical local values. */
export function readTributeStyleOverrides(): TributeStyleOverrides {
  if (typeof window === "undefined") {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(TRIBUTE_STYLE_OVERRIDES_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as Record<string, { sticky_note_color?: string; pen_style?: string }>;
    const normalized: TributeStyleOverrides = {};
    for (const [id, style] of Object.entries(parsed)) {
      normalized[id] = {
        sticky_note_color: normalizeStickyNoteColor(style?.sticky_note_color),
        pen_style: normalizePenStyle(style?.pen_style)
      };
    }
    return normalized;
  } catch {
    return {};
  }
}

export function writeTributeStyleOverride(tributeId: string, stickyColor: WallNoteColor, penStyle: WallPenStyle): void {
  if (!tributeId || typeof window === "undefined") {
    return;
  }
  const current = readTributeStyleOverrides();
  current[tributeId] = {
    sticky_note_color: stickyColor,
    pen_style: penStyle
  };
  // A successful server submission must remain successful if local storage is unavailable.
  try { window.localStorage.setItem(TRIBUTE_STYLE_OVERRIDES_KEY, JSON.stringify(current)); } catch { /* optional preference */ }
}
