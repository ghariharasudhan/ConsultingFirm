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

const PUBLIC_PAGES = ["/login", "/request", "/set-password", "/forgot-password"];

async function handle<T>(res: Response): Promise<T> {
  if (res.status === 401 && typeof window !== "undefined" && !PUBLIC_PAGES.some((p) => location.pathname.startsWith(p))) {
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

function json(method: string, path: string, body?: unknown) {
  return fetch(`/api/v1${path}`, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const api = {
  get: <T>(path: string) => fetch(`/api/v1${path}`, { credentials: "same-origin" }).then(handle<T>),
  post: <T = { ok: boolean }>(path: string, body?: unknown) => json("POST", path, body ?? {}).then(handle<T>),
  put: <T = { ok: boolean }>(path: string, body: unknown) => json("PUT", path, body).then(handle<T>),
  patch: <T = { ok: boolean }>(path: string, body: unknown) => json("PATCH", path, body).then(handle<T>),
  delete: <T = { ok: boolean }>(path: string) => json("DELETE", path).then(handle<T>),
  /** POST that returns a file. */
  postBlob: async (path: string, body: unknown): Promise<Blob> => {
    const res = await json("POST", path, body);
    return res.ok ? res.blob() : handle<never>(res);
  },
  form: <T = { ok: boolean }>(path: string, form: FormData) =>
    fetch(`/api/v1${path}`, { method: "POST", credentials: "same-origin", body: form }).then(handle<T>),
};

/** FormData from plain values; arrays add one entry per item, files are appended as-is. */
export function formData(values: Record<string, string | boolean | File | null | undefined | (string | File)[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) {
    if (v === null || v === undefined) continue;
    if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
    else f.append(k, typeof v === "boolean" ? String(v) : v);
  }
  return f;
}

export const fileUrl = (id: string, download = false) => `/api/v1/files/${id}${download ? "?inline=false" : ""}`;

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong.";
}
