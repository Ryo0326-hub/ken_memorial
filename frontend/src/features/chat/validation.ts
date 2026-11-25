import type { GroundingMode, SourceCard } from "./types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isGroundingMode(value: unknown): value is GroundingMode {
  return value === "profile" || value === "memory" || value === "mixed" || value === "uncertain" || value === "safety";
}

/** Source metadata is only displayed after all required fields are checked. */
export function isSourceCard(value: unknown): value is SourceCard {
  return isRecord(value) && typeof value.tribute_id === "string" && typeof value.title === "string"
    && typeof value.author_label === "string" && typeof value.snippet === "string";
}
