import { apiUrl, requestJson } from "@/lib/http";
import { normalizeTributePayload } from "./adapters";
import type { PublicTributeDto, SubmissionReceiptDto, SubmissionRequest, TributePayload } from "./types";

export const WALL_PAGE_SIZE = 20;
export type AuthorFilter = "all" | "true" | "false";

/** The wall intentionally requests image metadata, not embedded image payloads. */
export async function listPublicTributes(anonymous: AuthorFilter, signal?: AbortSignal, page = 1): Promise<PublicTributeDto[]> {
  const params = new URLSearchParams({ page: String(page), page_size: String(WALL_PAGE_SIZE) });
  if (anonymous !== "all") params.set("anonymous", anonymous);
  params.set("include_images", "false");
  const records = await requestJson<TributePayload<PublicTributeDto>[]>(`/api/tributes?${params}`, {
    signal, fallback: "Failed to load tribute wall",
  });
  return records.map(normalizeTributePayload);
}

export function submitTribute(payload: SubmissionRequest): Promise<SubmissionReceiptDto> {
  return requestJson("/api/tributes", { method: "POST", json: payload, fallback: "Submission failed" });
}

export function getTributeImageUrl(tribute: PublicTributeDto): string | null {
  if (tribute.image_data_url) return tribute.image_data_url;
  return tribute.has_image ? apiUrl(`/api/tributes/${encodeURIComponent(tribute.id)}/image`) : null;
}
