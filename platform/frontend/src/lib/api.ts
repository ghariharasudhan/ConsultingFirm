/** Thin fetch wrapper for the FastAPI backend (same-origin via the Next rewrite). */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function handle<T>(res: Response): Promise<T> {
  if (res.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) {
    location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiError(res.status, err.code ?? "error", err.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => fetch(`/api/v1${path}`, { credentials: "same-origin" }).then(handle<T>),
  post: <T = { ok: boolean }>(path: string, body?: unknown) =>
    fetch(`/api/v1${path}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    }).then(handle<T>),
  patch: <T = { ok: boolean }>(path: string, body: unknown) =>
    fetch(`/api/v1${path}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(handle<T>),
  form: <T = { ok: boolean }>(path: string, form: FormData) =>
    fetch(`/api/v1${path}`, { method: "POST", credentials: "same-origin", body: form }).then(handle<T>),
};

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong.";
}
