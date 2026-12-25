import { expect, it, vi } from "vitest";
import { createAdminApi } from "./api";
import { jsonResponse, mockApi, adminTribute } from "../../test/api";

it.each(["ai-include", "ai-exclude", "ai-reindex"] as const)("preserves the body contract for %s", async action => {
  mockApi((url, init) => {
    expect(url.pathname).toBe(`/api/admin/tributes/tribute-test-1/${action}`);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer synthetic-token");
    if (action === "ai-include") expect(JSON.parse(String(init.body))).toEqual({ ai_redacted_content: "Synthetic sanitized text" });
    else expect(init.body).toBeUndefined();
    return jsonResponse(adminTribute());
  });
  await createAdminApi("synthetic-token", vi.fn()).updateMemory("tribute-test-1", action, "Synthetic sanitized text");
});

it("preserves canonical types and private admin fields without wall style normalization", async () => {
  const record = adminTribute({ type: "memory_recollection", sticky_note_color: "sunshine", pen_style: "gel" });
  mockApi((url) => {
    expect(url.pathname).toBe("/api/admin/tributes");
    expect(url.searchParams.has("status")).toBe(false);
    expect(url.searchParams.get("page_size")).toBe("10");
    return jsonResponse([record]);
  });
  expect(await createAdminApi("synthetic-token", vi.fn()).listTributes("all")).toEqual([record]);
});
