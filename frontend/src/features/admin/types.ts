import type { FeedbackRating } from "@/features/chat/types";
import type { AIConsentBasis, AIUseStatus, MemoryDecoration, PaperTheme, TributeStatus, Visibility } from "@/features/tributes/types";

export type AdminLoginRequest = { email: string; password: string };
export type AdminLoginResponse = { access_token: string; token_type: string };
export type ModerationFilter = TributeStatus | "all";
export type ModerationAction = "approve" | "reject" | "hide" | "unhide" | "pin" | "unpin";
export type MemoryAction = "ai-include" | "ai-exclude" | "ai-reindex";

/** Optional fields preserve PATCH omission; explicit null has distinct server semantics. */
export type AdminTributePatch = {
  moderation_status?: TributeStatus | null;
  featured?: boolean | null;
  visibility?: Visibility | null;
  title?: string | null;
  content?: string | null;
  relationship_to_ken?: string | null;
  year_tag?: number | null;
  occasion_date?: string | null;
  moderation_notes?: string | null;
  image_data_url?: string | null;
  paper_theme?: PaperTheme | null;
  decorations?: MemoryDecoration[] | null;
  ai_consent?: boolean | null;
  ai_consent_basis?: AIConsentBasis | null;
  ai_redacted_content?: string | null;
  ai_use_status?: AIUseStatus | null;
};

export type PersonaProfileDto = {
  id: string;
  version: number;
  status: "draft" | "active" | "archived";
  profile: Record<string, unknown>;
  change_note: string;
  created_by: string;
  activated_by: string | null;
  created_at: string;
  updated_at: string;
  activated_at: string | null;
};

// The existing JSON editor receives server validation for the profile document.
export type PersonaDraft = { profile: Record<string, unknown>; change_note: string };
export type FeedbackDto = {
  id: string;
  request_id: string;
  rating: FeedbackRating;
  comment: string | null;
  reported_exchange: Record<string, unknown> | null;
  source_tribute_ids: string[];
  persona_version: number;
  generation_model: string;
  created_at: string;
  reviewed_at: string | null;
  resolution_notes: string | null;
};
