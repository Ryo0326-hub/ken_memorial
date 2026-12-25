import { requestJson, requestVoid, type AdminAuthorization } from "@/lib/http";
import { normalizeTributePayload } from "@/features/tributes/adapters";
import type { AdminTributeDto, TributePayload } from "@/features/tributes/types";
import type {
  AdminLoginRequest, AdminLoginResponse, AdminTributePatch, FeedbackDto, MemoryAction,
  ModerationAction, ModerationFilter, PersonaDraft, PersonaProfileDto,
} from "./types";

// Admin records include the full attachment for review.
export const MODERATION_PAGE_SIZE = 10;

export function loginAdmin(payload: AdminLoginRequest, signal?: AbortSignal): Promise<AdminLoginResponse> {
  return requestJson("/api/admin/login", { method: "POST", json: payload, signal, fallback: "Login failed" });
}

/** Bind protected endpoints to the current session; the caller owns login/storage/navigation. */
export function createAdminApi(token: string, onUnauthorized: () => void) {
  const auth: AdminAuthorization = { token, onUnauthorized };
  const tributePath = (id: string) => `/api/admin/tributes/${encodeURIComponent(id)}`;
  const personaPath = (id: string) => `/api/admin/ai/personas/${encodeURIComponent(id)}`;

  return {
    async listTributes(status: ModerationFilter, signal?: AbortSignal, page = 1): Promise<AdminTributeDto[]> {
      const query = new URLSearchParams({ page: String(page), page_size: String(MODERATION_PAGE_SIZE) });
      if (status !== "all") query.set("status", status);
      const records = await requestJson<TributePayload<AdminTributeDto>[]>(`/api/admin/tributes?${query}`, {
        auth, signal, fallback: "Failed to load admin tributes",
      });
      return records.map(normalizeTributePayload);
    },
    async patchTribute(id: string, payload: AdminTributePatch): Promise<AdminTributeDto> {
      const updated = await requestJson<TributePayload<AdminTributeDto>>(tributePath(id), {
        auth, method: "PATCH", json: payload, fallback: "Failed to save moderation changes",
      });
      return normalizeTributePayload(updated);
    },
    moderateTribute(id: string, action: ModerationAction): Promise<void> {
      return requestVoid(`${tributePath(id)}/${action}`, { auth, method: "POST", fallback: `Failed to ${action} tribute` });
    },
    updateMemory(id: string, action: MemoryAction, redactedContent: string): Promise<void> {
      return requestVoid(`${tributePath(id)}/${action}`, {
        auth, method: "POST", json: action === "ai-include" ? { ai_redacted_content: redactedContent } : undefined,
        fallback: `Failed to ${action.replace("ai-", "")} AI memory`,
      });
    },
    listPersonas(signal?: AbortSignal): Promise<PersonaProfileDto[]> {
      return requestJson("/api/admin/ai/personas", { auth, signal, fallback: "Request failed" });
    },
    listFeedback(signal?: AbortSignal): Promise<FeedbackDto[]> {
      return requestJson("/api/admin/ai/feedback", { auth, signal, fallback: "Request failed" });
    },
    savePersonaDraft(id: string, payload: PersonaDraft): Promise<void> {
      return requestVoid(personaPath(id), { auth, method: "PATCH", json: payload, fallback: "Request failed" });
    },
    createPersonaDraft(payload: PersonaDraft): Promise<PersonaProfileDto> {
      return requestJson("/api/admin/ai/personas", { auth, method: "POST", json: payload, fallback: "Request failed" });
    },
    activatePersona(id: string): Promise<void> {
      return requestVoid(`${personaPath(id)}/activate`, { auth, method: "POST", fallback: "Request failed" });
    },
    resolveFeedback(id: string, resolutionNotes: string | null): Promise<void> {
      return requestVoid(`/api/admin/ai/feedback/${encodeURIComponent(id)}`, {
        auth, method: "PATCH", json: { reviewed: true, resolution_notes: resolutionNotes }, fallback: "Request failed",
      });
    },
  };
}
