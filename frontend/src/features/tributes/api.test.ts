import { expect, it, vi } from "vitest";
import { getTributeImageUrl, listPublicTributes } from "./api";
import { jsonResponse, mockApi, publicTribute } from "../../test/api";

it("normalizes legacy response types without adding admin fields and forwards list cancellation", async () => {
  const controller = new AbortController();
  mockApi((url, init) => {
    expect(url.pathname).toBe("/api/tributes");
    expect(url.searchParams.get("anonymous")).toBe("false");
    expect(url.searchParams.get("include_images")).toBe("false");
    expect(init.signal).toBe(controller.signal);
    return jsonResponse([{ ...publicTribute(), type: "yearly_letter" }]);
  });
  const [record] = await listPublicTributes("false", controller.signal);
  expect(record.type).toBe("message");
  expect(record).not.toHaveProperty("submitted_name");
  expect(record).not.toHaveProperty("ai_consent");
});

it("uses embedded images when present and the shared base for image metadata", () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/base/");
  try {
    expect(getTributeImageUrl(publicTribute())).toBeNull();
    expect(getTributeImageUrl(publicTribute({ has_image: true }))).toBe("https://api.example.test/base/api/tributes/tribute-test-1/image");
    expect(getTributeImageUrl(publicTribute({ has_image: true, image_data_url: "data:image/png;base64,dGVzdA==" }))).toBe("data:image/png;base64,dGVzdA==");
  } finally {
    vi.unstubAllEnvs();
  }
});
