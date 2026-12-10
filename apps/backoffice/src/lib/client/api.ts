export function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const prefix = `${name}=`;
  const found = document.cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(prefix));
  return found ? decodeURIComponent(found.slice(prefix.length)) : "";
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: { issues?: { path: string; message: string }[] },
  ) {
    super(message);
  }
}

export async function apiFetch<T>(url: string, init: RequestInit = {}, retryOn401 = true): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (method !== "GET" && method !== "HEAD") {
    const csrf = readCookie("cz_admin_csrf");
    if (csrf) headers.set("x-csrf-token", csrf);
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: "same-origin",
  });

  if (res.status === 401 && retryOn401 && !url.includes("/auth/refresh") && !url.includes("/auth/login")) {
    const refreshRes = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
    });
    if (refreshRes.ok) {
      return apiFetch<T>(url, init, false);
    }
  }

  const json = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string; issues?: { path: string; message: string }[] };
  };

  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      json.error?.code || "REQUEST_FAILED",
      json.error?.message || `Erro HTTP ${res.status}`,
      json.error?.issues ? { issues: json.error.issues } : undefined,
    );
  }

  return json as T;
}
