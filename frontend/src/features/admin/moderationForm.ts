import type { AdminTributePatch } from "./types";
import type { AdminTributeDto, AIConsentBasis, AIUseStatus, MemoryDecoration, PaperTheme, TributeStatus, Visibility } from "@/features/tributes/types";

export type AdminPatchForm = {
  title: string;
  content: string;
  relationship_to_ken: string;
  year_tag: string;
  occasion_date: string;
  moderation_notes: string;
  visibility: Visibility;
  moderation_status: TributeStatus;
  featured: boolean;
  image_data_url: string | null;
  paper_theme: PaperTheme;
  decorations: MemoryDecoration[];
  ai_consent: boolean;
  ai_consent_basis: AIConsentBasis | "";
  ai_use_status: AIUseStatus;
  ai_redacted_content: string;
};

/** Populate the existing form from canonical admin data, including legacy-compatible defaults. */
export function makePatchForm(tribute: AdminTributeDto): AdminPatchForm {
  return {
    title: tribute.title ?? "",
    content: tribute.content,
    relationship_to_ken: tribute.relationship_to_ken ?? "",
    year_tag: tribute.year_tag ? String(tribute.year_tag) : "",
    occasion_date: tribute.occasion_date ?? "",
    moderation_notes: tribute.moderation_notes ?? "",
    visibility: tribute.visibility,
    moderation_status: tribute.status,
    featured: tribute.is_featured,
    image_data_url: tribute.image_data_url,
    paper_theme: tribute.paper_theme ?? "plain",
    decorations: tribute.decorations ?? [],
    ai_consent: tribute.ai_consent ?? false,
    ai_consent_basis: tribute.ai_consent_basis ?? "",
    ai_use_status: tribute.ai_use_status ?? "excluded",
    ai_redacted_content:
      tribute.ai_redacted_content ?? (tribute.ai_consent ? tribute.content : "")
  };
}

/** Preserve the existing explicit nulls, including date and AI-consent fields. */
export function toModerationPatch(patchForm: AdminPatchForm): AdminTributePatch {
  return {
    title: patchForm.title || null,
    content: patchForm.content || null,
    relationship_to_ken: patchForm.relationship_to_ken || null,
    year_tag: patchForm.year_tag ? Number(patchForm.year_tag) : null,
    occasion_date: patchForm.occasion_date || null,
    moderation_notes: patchForm.moderation_notes || null,
    visibility: patchForm.visibility,
    moderation_status: patchForm.moderation_status,
    featured: patchForm.featured,
    image_data_url: patchForm.image_data_url,
    paper_theme: patchForm.paper_theme,
    decorations: patchForm.decorations,
    ai_consent: patchForm.ai_consent,
    ai_consent_basis: patchForm.ai_consent ? patchForm.ai_consent_basis || null : null,
    ai_redacted_content: patchForm.ai_redacted_content || null,
    ai_use_status: patchForm.ai_use_status
  };
}
