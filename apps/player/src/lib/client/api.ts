"use client";

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function readCsrfToken(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)cz_player_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

/** Mensagem para respostas de sessão/CSRF (401/403) de rotas protegidas; null nos demais casos. */
export function sessionErrorMessage(status: number): string | null {
  if (status === 401) return "Entre na sua conta para jogar.";
  if (status === 403) return "Sua sessão foi atualizada. Recarregue a página e tente de novo.";
  return null;
}

export async function playerFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = new Headers(init?.headers ?? {});
  if (method !== "GET" && method !== "HEAD") {
    headers.set("content-type", "application/json");
    const csrf = readCsrfToken();
    if (csrf) headers.set("x-csrf-token", csrf);
  }

  const res = await fetch(url, {
    ...init,
    method,
    headers,
    cache: "no-store",
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text.trim().length > 0) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new ApiClientError(res.status, "INVALID_RESPONSE", "Resposta inválida recebida do servidor.");
    }
  }

  if (!res.ok) {
    const errObj = json.error as { code?: string; message?: string } | undefined;
    throw new ApiClientError(
      res.status,
      errObj?.code ?? `HTTP_${res.status}`,
      errObj?.message ?? "Falha na operação solicitada.",
    );
  }

  return json as T;
}
