/** Shared HTTP transport. React state, endpoint paths and stream decoding belong to callers. */
export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

export type AdminAuthorization = {
  token: string;
  onUnauthorized: () => void;
};

type RequestOptions = Omit<RequestInit, "body"> & {
  json?: unknown;
  fallback: string;
  auth?: AdminAuthorization;
};

/** Preserve same-origin proxy usage and configured base-path prefixes. */
export function apiUrl(path: string): string {
  return `${(import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "")}${path}`;
}

function nonBlank(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function field(value: unknown, key: string): unknown {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
}

/** FastAPI validation errors, HTTPException detail, and plain proxy errors share one decoder. */
async function errorMessage(response: Response, fallback: string, signal?: AbortSignal | null): Promise<string> {
  try {
    signal?.throwIfAborted();
    const contentType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    // Reverse proxies can return whole HTML error documents. Keep the UI message concise.
    if (contentType === "text/html" || contentType === "application/xhtml+xml") return fallback;
    if (contentType === "application/json" || contentType.endsWith("+json")) {
      const payload: unknown = await response.json();
      const detail = field(payload, "detail");
      const validation = Array.isArray(detail)
        ? detail.map(entry => nonBlank(field(entry, "msg"))?.trim()).filter(Boolean).join(", ")
        : undefined;
      return nonBlank(detail) ?? nonBlank(validation) ?? nonBlank(field(detail, "msg"))
        ?? nonBlank(field(payload, "message")) ?? fallback;
    }
    return (await response.text()).trim() || fallback;
  } catch (error) {
    // A cancelled request is not an HTTP failure, including cancellation during body reads.
    if (signal?.aborted || field(error, "name") === "AbortError") throw error;
    return fallback;
  }
}

/** Check HTTP status without consuming a successful body. The caller owns stream lifetime. */
export async function requestResponse(path: string, options: RequestOptions): Promise<Response> {
  const { json, fallback, auth, headers: initialHeaders, ...init } = options;
  const headers = new Headers(initialHeaders);
  if ((json !== undefined || auth) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (auth) headers.set("Authorization", `Bearer ${auth.token}`);
  const response = await fetch(apiUrl(path), {
    ...init,
    headers,
    body: json === undefined ? undefined : JSON.stringify(json),
  });
  // Fetch implementations or proxies may finish despite an earlier cancellation.
  init.signal?.throwIfAborted();
  if (auth && (response.status === 401 || response.status === 403)) {
    auth.onUnauthorized();
    throw new ApiError(response.status, "Session expired. Please sign in again.");
  }
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response, fallback, init.signal));
  return response;
}

/** The endpoint supplies its DTO type; no implicit JSON decoding occurs in requestResponse. */
export async function requestJson<T>(path: string, options: RequestOptions): Promise<T> {
  const response = await requestResponse(path, options);
  return (await response.json()) as T;
}

/** Commands whose caller only needs successful completion must also accept empty bodies. */
export async function requestVoid(path: string, options: RequestOptions): Promise<void> {
  await requestResponse(path, options);
}
