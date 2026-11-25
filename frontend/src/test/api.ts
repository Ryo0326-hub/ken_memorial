import { afterEach, expect, vi } from "vitest";
import type { PublicTributeDto, AdminTributeDto } from "@/features/tributes/types";

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response> | undefined;
let unexpected: string[] = [];

/** Replace only HTTP transport; real components, hooks and parsers still run. */
export function mockApi(handler: Handler): void {
  unexpected = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
    const result = await handler(url, init);
    if (result) return result;
    unexpected.push(`${init.method ?? "GET"} ${url.pathname}${url.search}`);
    throw new Error(`Unexpected API request: ${unexpected[unexpected.length - 1]}`);
  }));
}

afterEach(() => { expect(unexpected, "Unrecognized requests must never reach a real backend").toEqual([]); });

export function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

/** Synthetic public DTO; deliberately excludes admin-only and contributor-private fields. */
export function publicTribute(overrides: Partial<PublicTributeDto> = {}): PublicTributeDto {
  return {
    id: "tribute-test-1", type: "message", title: "A synthetic memory",
    content: "A kind memory shared by a test friend.", display_mode: "anonymous",
    relationship_to_ken: null, year_tag: null, occasion_date: null, image_data_url: null,
    sticky_note_color: "mint", pen_style: "classic", paper_theme: "plain", decorations: [],
    public_display_name: "Anonymous", public_author_label: "Anonymous", is_anonymous: true,
    submitted_at: "2024-01-01T12:00:00Z", created_at: "2024-01-01T12:00:00Z",
    approved_at: "2024-01-02T12:00:00Z", is_featured: false, has_image: false,
    ...overrides,
  };
}

/** Admin fixture with explicit private metadata; never sent by the public fixture. */
export function adminTribute(overrides: Partial<AdminTributeDto> = {}): AdminTributeDto {
  return {
    ...publicTribute(), status: "pending", visibility: "public", submitted_name: "Synthetic contributor",
    moderation_notes: null, updated_at: "2024-01-02T12:00:00Z", ai_consent: false,
    ai_consent_policy_version: null, ai_consent_at: null, ai_consent_basis: null,
    ai_use_status: "excluded", ai_redacted_content: null, ai_indexed_at: null, ai_index_error: null,
    ...overrides,
  };
}

export const chatConfig = {
  enabled: true, persona_version: 1, notice_version: "phase0-test-notice",
  notice: "An AI-assisted memorial guide. It does not speak as Ken.",
  starter_prompts: ["What sports did Ken enjoy?"], max_message_characters: 1000,
};
