import { afterEach, expect, it, vi } from "vitest";
import { apiUrl, requestJson, requestResponse, requestVoid, ApiError } from "./http";
import { jsonResponse, mockApi } from "../test/api";

afterEach(() => vi.unstubAllEnvs());

it.each(["", "https://api.example.test///"])("resolves API paths for base %s", base => {
  vi.stubEnv("VITE_API_BASE_URL", base);
  expect(apiUrl("/api/tributes")).toBe(`${base.replace(/\/+$/, "")}/api/tributes`);
});

it("preserves request options, serializes explicit nulls, and merges headers", async () => {
  const controller = new AbortController();
  mockApi((url, init) => {
    expect(url.pathname).toBe("/api/example");
    expect(init.method).toBe("PATCH");
    expect(init.signal).toBe(controller.signal);
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(new Headers(init.headers).get("x-test")).toBe("present");
    expect(JSON.parse(String(init.body))).toEqual({ occasion_date: null });
    return jsonResponse({ id: "test" });
  });
  await expect(requestJson<{ id: string }>("/api/example", {
    method: "PATCH", json: { occasion_date: null, omitted: undefined },
    headers: new Headers({ "X-Test": "present" }), signal: controller.signal, fallback: "Failed",
  })).resolves.toEqual({ id: "test" });
});

it.each([
  [{ detail: "Denied" }, "Denied"],
  [{ detail: [{ msg: "First" }, { msg: " Second " }, null, {}] }, "First, Second"],
  [{ detail: { msg: "Invalid" } }, "Invalid"],
  [{ message: "Unavailable" }, "Unavailable"],
  [null, "Fallback"],
  [{ detail: [{ msg: "  " }] }, "Fallback"],
])("decodes error payload %j and retains HTTP status", async (payload, message) => {
  mockApi(() => jsonResponse(payload, 422));
  const promise = requestJson("/api/example", { fallback: "Fallback" });
  await expect(promise).rejects.toMatchObject({ name: "ApiError", status: 422, message });
});

it.each([
  ["Gateway unavailable", "text/plain", "Gateway unavailable"],
  ["{invalid", "application/json", "Fallback"],
  ['{"detail":"Denied"}', "Application/JSON; charset=utf-8", "Denied"],
  ['{"message":"Unavailable"}', "application/problem+json", "Unavailable"],
  ["<!doctype html><html><body>Proxy error</body></html>", "text/html; charset=utf-8", "Fallback"],
  ["  ", "text/plain", "Fallback"],
])("handles response body %s", async (body, contentType, message) => {
  mockApi(() => new Response(body, { status: 502, headers: { "Content-Type": contentType } }));
  await expect(requestResponse("/api/example", { fallback: "Fallback" })).rejects.toMatchObject({ status: 502, message });
});

it.each([401, 403])("notifies only authenticated consumers on %s", async status => {
  const onUnauthorized = vi.fn();
  mockApi((_url, init) => {
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer synthetic-token");
    return jsonResponse({ detail: "Denied" }, status);
  });
  await expect(requestResponse("/api/admin/example", { fallback: "Failed", auth: { token: "synthetic-token", onUnauthorized } })).rejects.toMatchObject({ status, message: "Session expired. Please sign in again." });
  expect(onUnauthorized).toHaveBeenCalledOnce();
});

it("preserves public/login auth errors without logging anyone out", async () => {
  mockApi((_url, init) => {
    expect(new Headers(init.headers).has("authorization")).toBe(false);
    return jsonResponse({ detail: "Invalid credentials" }, 401);
  });
  await expect(requestJson("/api/admin/login", { fallback: "Failed" })).rejects.toEqual(new ApiError(401, "Invalid credentials"));
});

it("passes through cancellation and network failures", async () => {
  const abort = new DOMException("Cancelled", "AbortError");
  const controller = new AbortController();
  mockApi((_url, init) => { expect(init.signal).toBe(controller.signal); throw abort; });
  await expect(requestResponse("/api/example", { fallback: "Failed", signal: controller.signal })).rejects.toBe(abort);
  const failure = new TypeError("Failed to fetch");
  mockApi(() => { throw failure; });
  await expect(requestJson("/api/example", { fallback: "Failed" })).rejects.toBe(failure);
});

it("does not swallow an abort while decoding an error body", async () => {
  const abort = new DOMException("Cancelled", "AbortError");
  const response = jsonResponse({}, 422);
  vi.spyOn(response, "json").mockRejectedValue(abort);
  mockApi(() => response);
  await expect(requestResponse("/api/example", { fallback: "Failed" })).rejects.toBe(abort);
});

it("returns an unread NDJSON response and accepts no-content mutations", async () => {
  const response = new Response('{"type":"final"}\n', { headers: { "Content-Type": "application/x-ndjson" } });
  mockApi(() => response);
  const result = await requestResponse("/api/example", { fallback: "Failed", headers: { Accept: "application/x-ndjson" } });
  expect(result).toBe(response);
  expect(result.bodyUsed).toBe(false);
  expect(await result.text()).toBe('{"type":"final"}\n');
  mockApi(() => new Response(null, { status: 204 }));
  await expect(requestVoid("/api/example", { method: "POST", fallback: "Failed" })).resolves.toBeUndefined();
});

it("ignores a protected response that arrives after cancellation instead of logging out", async () => {
  const controller = new AbortController();
  const onUnauthorized = vi.fn();
  mockApi(() => { controller.abort(); return jsonResponse({ detail: "Obsolete session response" }, 401); });
  await expect(requestResponse("/api/admin/example", { fallback: "Failed", signal: controller.signal,
    auth: { token: "synthetic-token", onUnauthorized } })).rejects.toMatchObject({ name: "AbortError" });
  expect(onUnauthorized).not.toHaveBeenCalled();
});
