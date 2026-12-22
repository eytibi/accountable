/** Typed fetch wrapper. A 422 becomes errors by field; anything else becomes a message for a toast. */

export const NETWORK_MESSAGE = "Couldn't reach Accountable. Check that it's running, then try again.";

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export async function api<T>(path: string, options: { method?: Method; body?: unknown } = {}): Promise<T> {
  const { method = "GET", body } = options;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, NETWORK_MESSAGE);
  }
  if (response.status === 204) return undefined as T;
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const data = (payload ?? {}) as { detail?: unknown; errors?: Record<string, string> };
    const message = typeof data.detail === "string" ? data.detail : `Something went wrong (${response.status})`;
    throw new ApiError(response.status, message, response.status === 422 ? (data.errors ?? {}) : {});
  }
  return payload as T;
}

/** A message for a toast, from any error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 422 && Object.keys(error.fieldErrors).length) return "Check the highlighted fields";
    return error.message;
  }
  return "Something went wrong";
}

export const get = <T,>(path: string) => api<T>(path);
export const post = <T,>(path: string, body: unknown) => api<T>(path, { method: "POST", body });
export const patch = <T,>(path: string, body: unknown) => api<T>(path, { method: "PATCH", body });
export const del = (path: string) => api<void>(path, { method: "DELETE" });

/** A link to another record, as the API sends it. */
export interface Ref {
  id: number;
  name: string;
}
