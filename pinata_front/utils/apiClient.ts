/**
 * The Pinata API, reached through the app's own server (app/api/[...path]),
 * so the browser never learns the API's address.
 */
const API_BASE = "/api";

/** An API error, carrying the API's own message and the HTTP status (0 if unreachable). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH";
  body?: unknown;
}

/**
 * Calls the API and returns its JSON. The HttpOnly session cookie, which the
 * API sets on sign-in, is a cookie of this origin and goes along. Throws ApiError
 * with the API's `{"error": "..."}` message on any non-2xx status.
 */
export async function apiRequest<T>(
  path: string,
  { method = "GET", body }: ApiRequestOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      "Could not reach the Pinata API. Check that it is running.",
      0,
    );
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `The request failed (HTTP ${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}
