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

/** Send only deliberately changed fields so an ordinary save preserves later moderation actions. */
export function toModerationPatch(form: AdminPatchForm, selectedTribute: AdminTributeDto): AdminTributePatch {
  const original = makePatchForm(selectedTribute);
  const patch: AdminTributePatch = {};
  if (form.title !== original.title) patch.title = form.title || null;
  if (form.content !== original.content) patch.content = form.content || null;
  if (form.relationship_to_ken !== original.relationship_to_ken) patch.relationship_to_ken = form.relationship_to_ken || null;
  if (form.year_tag !== original.year_tag) patch.year_tag = form.year_tag ? Number(form.year_tag) : null;
  if (form.occasion_date !== original.occasion_date) patch.occasion_date = form.occasion_date || null;
  if (form.moderation_notes !== original.moderation_notes) patch.moderation_notes = form.moderation_notes || null;
  if (form.visibility !== original.visibility) patch.visibility = form.visibility;
  if (form.moderation_status !== original.moderation_status) patch.moderation_status = form.moderation_status;
  if (form.featured !== original.featured) patch.featured = form.featured;
  if (form.image_data_url !== original.image_data_url) patch.image_data_url = form.image_data_url;
  if (form.paper_theme !== original.paper_theme) patch.paper_theme = form.paper_theme;
  if (JSON.stringify(form.decorations) !== JSON.stringify(original.decorations)) patch.decorations = form.decorations;

  if (form.ai_consent !== original.ai_consent) {
    patch.ai_consent = form.ai_consent;
    patch.ai_consent_basis = form.ai_consent ? form.ai_consent_basis || null : null;
  } else if (form.ai_consent && form.ai_consent_basis !== original.ai_consent_basis) {
    patch.ai_consent_basis = form.ai_consent_basis || null;
  }
  if (form.ai_redacted_content !== original.ai_redacted_content) {
    patch.ai_redacted_content = form.ai_redacted_content || null;
  }
  return patch;
}
