import { z } from "zod";
import { AUTHORIZED_DEMO_ROUTES } from "@/lib/cms/model";

/** Eventos aceitos. Nenhum campo livre: tudo é enum, número limitado ou rota normalizada. */
export const EVENT_TYPES = ["page_view", "session_start", "session_end", "demo_open", "navigation_error", "http_error", "performance_sample"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const CANONICAL_ROUTES = ["/", "/catalog", "/login", "/register", "/recover", "/account", "/wallet", "/favorites", "/recent", "/ajuda", ...AUTHORIZED_DEMO_ROUTES] as const;

/** Reduz qualquer caminho a uma rota canônica conhecida; o resto vira "/other" (sem IDs, query, hash ou PII). */
export function normalizeRoute(raw: string): string {
  const pathOnly = raw.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if ((CANONICAL_ROUTES as readonly string[]).includes(pathOnly)) return pathOnly;
  if (pathOnly.startsWith("/account/")) return "/account/*";
  return "/other";
}

/** Endpoints do BFF por allowlist (1º segmento + 2º só se conhecido): IDs, tokens e query nunca entram. */
const ENDPOINTS: Record<string, readonly string[]> = {
  auth: ["csrf", "login", "logout", "me", "mfa", "password-reset", "refresh", "register"],
  wallet: [],
  catalog: [],
  play: ["round", "arcade"],
  pam: ["activity", "close-account", "limits", "mfa", "password", "privacy", "profile", "self-exclusion", "sessions", "verifications", "voluntary-suspension"],
  history: [],
  rounds: [],
  verify: [],
  services: ["health"],
  health: [],
  telemetry: [],
  cms: [],
};

export function normalizeEndpoint(raw: string): string {
  const [first = "", second = ""] = raw.split(/[?#]/)[0].replace(/^\/api\//, "").split("/");
  if (!raw.startsWith("/api/") || !Object.hasOwn(ENDPOINTS, first)) return "/api/other";
  return ENDPOINTS[first].includes(second) ? `/api/${first}/${second}` : `/api/${first}`;
}

const uuid = z.uuid();
const base = {
  eventId: uuid,
  sessionId: uuid,
  visitorId: uuid.optional(),
  route: z.string().max(200).transform(normalizeRoute),
  device: z.enum(["mobile", "tablet", "desktop"]),
};

export const EventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("page_view"), ...base }).strict(),
  z.object({ type: z.literal("session_start"), ...base }).strict(),
  z.object({ type: z.literal("session_end"), ...base, durationSec: z.number().int().min(0).max(86_400) }).strict(),
  z.object({ type: z.literal("demo_open"), ...base, demoRoute: z.enum(AUTHORIZED_DEMO_ROUTES) }).strict(),
  z.object({ type: z.literal("navigation_error"), ...base, kind: z.enum(["not_found", "client_error"]) }).strict(),
  z
    .object({ type: z.literal("http_error"), ...base, endpoint: z.string().max(200).transform(normalizeEndpoint), status: z.number().int().min(400).max(599) })
    .strict(),
  z
    .object({
      type: z.literal("performance_sample"),
      ...base,
      metric: z.enum(["LCP", "CLS", "INP", "TTFB", "FCP"]),
      value: z.number().finite().min(0).max(120_000),
    })
    .strict(),
]);
export type AnalyticsEvent = z.infer<typeof EventSchema>;

export const BatchSchema = z.object({ events: z.array(z.unknown()).min(1).max(25) }).strict();

/** Motivo agregado de rejeição (nunca o conteúdo do evento). */
export function rejectionReason(raw: unknown): string {
  if (!raw || typeof raw !== "object") return "NOT_OBJECT";
  const type = (raw as { type?: unknown }).type;
  if (typeof type !== "string" || !(EVENT_TYPES as readonly string[]).includes(type)) return "UNKNOWN_TYPE";
  const keys = Object.keys(raw);
  if (keys.some((k) => /pass|token|secret|cpf|document|email|card|pix|message|form/i.test(k))) return "FORBIDDEN_FIELD";
  return "SCHEMA_VIOLATION";
}
