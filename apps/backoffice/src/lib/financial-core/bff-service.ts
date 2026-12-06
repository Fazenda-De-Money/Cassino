import "server-only";
import type { NextResponse } from "next/server";
import { getDb } from "@/db";
import { logAuditEvent } from "@/lib/security/audit";
import { jsonError } from "@/lib/security/guard";
import { getDashboardStats, listReconciliationReports, listWalletsAdmin } from "@/lib/services/admin-service";
import { getPlayerTransactions, getPlayerWallet } from "@/lib/services/pam-service";
import type { AuthenticatedActor } from "@/lib/types";
import {
  FinancialCoreAdapterError,
  checkReadyz,
  getReservationById,
  getTransactionById,
  getWalletByOwner,
  getWalletEntries,
  listReconciliations,
} from "./client";
import { getFinancialCoreConfig } from "./config";
import type {
  DataOrigin,
  FinancialCoreEntryHistoryPage,
  FinancialCoreReconciliationReport,
  FinancialCoreReservation,
  FinancialCoreTransaction,
  FinancialCoreWallet,
  LocalServiceProbe,
  ServiceConnectionStatus,
} from "./contracts";

export function mapAdapterErrorToStatus(err: unknown): "MISCONFIGURED" | "DISCONNECTED" | "UNAVAILABLE" {
  if (err instanceof FinancialCoreAdapterError) {
    if (err.code === "MISCONFIGURED" || err.code === "MISSING_CREDENTIALS") return "MISCONFIGURED";
    if (err.code === "DISCONNECTED") return "DISCONNECTED";
    return "UNAVAILABLE";
  }
  return "UNAVAILABLE";
}

function errorDetail(err: unknown, fallback: string): { detail: string; errorCode: string } {
  if (err instanceof FinancialCoreAdapterError) {
    return { detail: err.message, errorCode: err.code };
  }
  return { detail: fallback, errorCode: "UNEXPECTED_ERROR" };
}

async function probeOptionalHttpService(opts: {
  id: "player_frontend_http" | "game_engine_http" | "payment_simulator_http";
  label: string;
  defaultPort: number;
  healthPaths: string[];
  conf: { url: string | null; configError: string | null };
  checkedAt: string;
}): Promise<LocalServiceProbe> {
  if (opts.conf.configError) {
    return {
      id: opts.id,
      label: opts.label,
      endpoint: `http://127.0.0.1:${opts.defaultPort}`,
      status: "NOT_CONFIGURED",
      latencyMs: null,
      detail: opts.conf.configError,
      dataOrigin: "MISCONFIGURED",
      checkedAt: opts.checkedAt,
    };
  }
  if (!opts.conf.url) {
    return {
      id: opts.id,
      label: opts.label,
      endpoint: `http://127.0.0.1:${opts.defaultPort} (não configurado)`,
      status: "NOT_CONFIGURED",
      latencyMs: null,
      detail: "Serviço opcional não habilitado via variável de ambiente neste terminal.",
      dataOrigin: "DISCONNECTED",
      checkedAt: opts.checkedAt,
    };
  }
  const started = performance.now();
  try {
    for (const healthPath of opts.healthPaths) {
      const res = await fetch(`${opts.conf.url}${healthPath}`, {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(800),
      });
      const latencyMs = Math.round(performance.now() - started);
      if (res.ok) {
        return {
          id: opts.id,
          label: opts.label,
          endpoint: opts.conf.url,
          status: "ONLINE",
          latencyMs,
          detail: `Endpoint ${healthPath} respondeu HTTP 200 OK.`,
          dataOrigin: "SIMULATED_PAM_LOCAL",
          checkedAt: opts.checkedAt,
        };
      }
      if (res.status !== 404 || healthPath === opts.healthPaths[opts.healthPaths.length - 1]) {
        return {
          id: opts.id,
          label: opts.label,
          endpoint: opts.conf.url,
          status: res.status >= 500 ? "UNAVAILABLE" : "DEGRADED",
          latencyMs,
          detail: `Serviço retornou HTTP ${res.status} em ${healthPath}.`,
          dataOrigin: "UNAVAILABLE",
          checkedAt: opts.checkedAt,
        };
      }
    }
    return {
      id: opts.id,
      label: opts.label,
      endpoint: opts.conf.url,
      status: "UNAVAILABLE",
      latencyMs: Math.round(performance.now() - started),
      detail: "Nenhum endpoint de saúde respondeu 200 OK.",
      dataOrigin: "UNAVAILABLE",
      checkedAt: opts.checkedAt,
    };
  } catch {
    return {
      id: opts.id,
      label: opts.label,
      endpoint: opts.conf.url,
      status: "OFFLINE",
      latencyMs: null,
      detail: "Sem resposta TCP no endereço loopback configurado.",
      dataOrigin: "DISCONNECTED",
      checkedAt: opts.checkedAt,
    };
  }
}

export async function probeLocalServicesHealth(): Promise<LocalServiceProbe[]> {
  const checkedAt = new Date().toISOString();
  const cfg = getFinancialCoreConfig();

  let pamProbe: LocalServiceProbe;
  const pamStarted = performance.now();
  try {
    getDb().prepare("SELECT 1").get();
    pamProbe = {
      id: "pam_sqlite",
      label: "PAM / Back-Office Local (Terminal 3)",
      endpoint: "http://127.0.0.1:3000 (SQLite)",
      status: "ONLINE",
      latencyMs: Math.round(performance.now() - pamStarted),
      detail: "Base PAM local operacional com dados sintéticos isolados.",
      dataOrigin: "SIMULATED_PAM_LOCAL",
      checkedAt,
    };
  } catch {
    pamProbe = {
      id: "pam_sqlite",
      label: "PAM / Back-Office Local (Terminal 3)",
      endpoint: "http://127.0.0.1:3000 (SQLite)",
      status: "UNAVAILABLE",
      latencyMs: Math.round(performance.now() - pamStarted),
      detail: "Falha ao consultar banco SQLite local do PAM.",
      dataOrigin: "UNAVAILABLE",
      checkedAt,
    };
  }

  const probeFc = async (): Promise<LocalServiceProbe> => {
    if (cfg.configError) {
      return {
        id: "financial_core_http",
        label: "Financial Core (Terminal 1 · Ledger FCRED)",
        endpoint: cfg.baseUrl,
        status: "NOT_CONFIGURED",
        latencyMs: null,
        detail: cfg.configError,
        dataOrigin: "MISCONFIGURED",
        authMode: cfg.authMode,
        checkedAt,
      };
    }
    try {
      const ready = await checkReadyz();
      const degraded = ready.data.postgres === "up" && ready.data.redis === "degraded";
      const status = degraded ? "DEGRADED" : ready.data.postgres === "up" ? "ONLINE" : "UNAVAILABLE";
      return {
        id: "financial_core_http",
        label: "Financial Core (Terminal 1 · Ledger FCRED)",
        endpoint: cfg.baseUrl,
        status,
        latencyMs: ready.latencyMs,
        detail: degraded
          ? "PostgreSQL operacional; Redis em modo degradado (fail-open)."
          : "Serviço local pronto para consultas autenticadas.",
        dataOrigin: "LIVE_FINANCIAL_CORE",
        authMode: cfg.authMode,
        dependencies: { postgres: ready.data.postgres, redis: ready.data.redis },
        checkedAt,
      };
    } catch (err) {
      const mapped = mapAdapterErrorToStatus(err);
      const info = errorDetail(err, "Financial Core indisponível.");
      return {
        id: "financial_core_http",
        label: "Financial Core (Terminal 1 · Ledger FCRED)",
        endpoint: cfg.baseUrl,
        status: mapped === "DISCONNECTED" ? "OFFLINE" : mapped === "MISCONFIGURED" ? "NOT_CONFIGURED" : "UNAVAILABLE",
        latencyMs: null,
        detail: info.detail,
        dataOrigin: mapped,
        authMode: cfg.authMode,
        checkedAt,
      };
    }
  };

  const playerPort = (() => {
    try {
      return cfg.playerFrontend.url ? new URL(cfg.playerFrontend.url).port || "3002" : "3002";
    } catch {
      return "3002";
    }
  })();

  const [fcProbe, playerProbe, gameProbe, payProbe] = await Promise.all([
    probeFc(),
    probeOptionalHttpService({
      id: "player_frontend_http",
      label: `Player Frontend (Terminal 3 · :${playerPort})`,
      defaultPort: 3002,
      healthPaths: ["/api/health"],
      conf: cfg.playerFrontend,
      checkedAt,
    }),
    probeOptionalHttpService({
      id: "game_engine_http",
      label: "Game Engine / RNG (Terminal 2)",
      defaultPort: 8081,
      healthPaths: ["/readyz", "/healthz"],
      conf: cfg.gameEngine,
      checkedAt,
    }),
    probeOptionalHttpService({
      id: "payment_simulator_http",
      label: "Payment Simulator (Terminal 4)",
      defaultPort: 8082,
      healthPaths: ["/health"],
      conf: cfg.paymentSimulator,
      checkedAt,
    }),
  ]);

  return [fcProbe, pamProbe, playerProbe, gameProbe, payProbe];
}

export async function getPlayerFinancialView(actor: AuthenticatedActor) {
  const local = getPlayerWallet(actor.id);
  try {
    const fcWallet = await getWalletByOwner(actor.id, { mode: "player", subject: actor.id });
    if (fcWallet.owner_id !== actor.id) {
      return {
        ...local,
        localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
        financialCore: {
          status: "UNAVAILABLE" as ServiceConnectionStatus,
          dataOrigin: "UNAVAILABLE" as DataOrigin,
          wallet: null as FinancialCoreWallet | null,
          detail: "Divergência de propriedade retornada pelo Financial Core.",
          errorCode: "OWNER_MISMATCH",
        },
      };
    }
    return {
      ...local,
      localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
      financialCore: {
        status: "CONNECTED" as ServiceConnectionStatus,
        dataOrigin: "LIVE_FINANCIAL_CORE" as DataOrigin,
        wallet: fcWallet,
        walletProvisioned: true,
        detail: "Saldo real em tempo real consultado no Financial Core.",
        errorCode: null as string | null,
      },
    };
  } catch (err) {
    if (err instanceof FinancialCoreAdapterError && err.code === "NOT_FOUND") {
      return {
        ...local,
        localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
        financialCore: {
          status: "CONNECTED" as ServiceConnectionStatus,
          dataOrigin: "LIVE_FINANCIAL_CORE" as DataOrigin,
          wallet: null as FinancialCoreWallet | null,
          walletProvisioned: false,
          detail: "Carteira ainda não provisionada no Financial Core para esta conta.",
          errorCode: "NOT_FOUND",
        },
      };
    }
    const status = mapAdapterErrorToStatus(err);
    const info = errorDetail(err, "Financial Core inacessível no momento.");
    return {
      ...local,
      localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
      financialCore: {
        status,
        dataOrigin: status as DataOrigin,
        wallet: null as FinancialCoreWallet | null,
        walletProvisioned: false,
        detail: info.detail,
        errorCode: info.errorCode,
      },
    };
  }
}

export async function getPlayerFinancialEntries(
  actor: AuthenticatedActor,
  opts?: { cursor?: number; limit?: number },
) {
  const localTransactions = getPlayerTransactions(actor.id);
  try {
    const fcWallet = await getWalletByOwner(actor.id, { mode: "player", subject: actor.id });
    if (fcWallet.owner_id !== actor.id) {
      return {
        transactions: localTransactions,
        localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
        financialCore: {
          status: "UNAVAILABLE" as ServiceConnectionStatus,
          dataOrigin: "UNAVAILABLE" as DataOrigin,
          walletId: null as string | null,
          items: [] as FinancialCoreEntryHistoryPage["items"],
          nextCursor: null as number | null,
          hasMore: false,
          detail: "Divergência de propriedade na carteira Financial Core.",
          errorCode: "OWNER_MISMATCH",
        },
      };
    }
    const page = await getWalletEntries(fcWallet.id, opts, { mode: "player", subject: actor.id });
    return {
      transactions: localTransactions,
      localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
      financialCore: {
        status: "CONNECTED" as ServiceConnectionStatus,
        dataOrigin: "LIVE_FINANCIAL_CORE" as DataOrigin,
        walletId: fcWallet.id,
        walletProvisioned: true,
        items: page.items,
        nextCursor: page.next_cursor ?? null,
        hasMore: page.has_more,
        detail: "Extrato real consultado diretamente do Financial Core.",
        errorCode: null as string | null,
      },
    };
  } catch (err) {
    if (err instanceof FinancialCoreAdapterError && err.code === "NOT_FOUND") {
      return {
        transactions: localTransactions,
        localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
        financialCore: {
          status: "CONNECTED" as ServiceConnectionStatus,
          dataOrigin: "LIVE_FINANCIAL_CORE" as DataOrigin,
          walletId: null as string | null,
          walletProvisioned: false,
          items: [] as FinancialCoreEntryHistoryPage["items"],
          nextCursor: null as number | null,
          hasMore: false,
          detail: "Carteira ainda não provisionada no Financial Core para esta conta.",
          errorCode: "NOT_FOUND",
        },
      };
    }
    const status = mapAdapterErrorToStatus(err);
    const info = errorDetail(err, "Extrato do Financial Core indisponível.");
    return {
      transactions: localTransactions,
      localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
      financialCore: {
        status,
        dataOrigin: status as DataOrigin,
        walletId: null as string | null,
        walletProvisioned: false,
        items: [] as FinancialCoreEntryHistoryPage["items"],
        nextCursor: null as number | null,
        hasMore: false,
        detail: info.detail,
        errorCode: info.errorCode,
      },
    };
  }
}

export async function getDashboardHybrid() {
  const stats = getDashboardStats();
  const servicesHealth = await probeLocalServicesHealth();
  return {
    ...stats,
    dataOrigin: "SIMULATED_PAM_LOCAL" as const,
    servicesHealth,
  };
}

async function mapBounded<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, () => worker()));
  return results;
}

export async function listAdminWalletsHybrid(
  actor: AuthenticatedActor,
  params: { page: number; pageSize: number; search: string },
) {
  const local = listWalletsAdmin(params.page, params.pageSize, params.search);
  const cfg = getFinancialCoreConfig();
  const probes = await probeLocalServicesHealth();
  const fcProbe = probes.find((p) => p.id === "financial_core_http");

  if (!fcProbe || (fcProbe.status !== "CONNECTED" && fcProbe.status !== "ONLINE" && fcProbe.status !== "DEGRADED")) {
    const connStatus = (fcProbe?.dataOrigin === "LIVE_FINANCIAL_CORE" ? "CONNECTED" : (fcProbe?.dataOrigin ?? "DISCONNECTED")) as ServiceConnectionStatus;
    return {
      ...local,
      localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
      financialCoreSummary: {
        status: connStatus,
        dataOrigin: connStatus as DataOrigin,
        detail: fcProbe?.detail ?? "Financial Core offline.",
      },
      items: local.items.map((row) => ({
        ...row,
        financialCoreWallet: null as FinancialCoreWallet | null,
        financialCoreStatus: connStatus,
      })),
    };
  }

  if (!cfg.tokenSecret && !cfg.adminApiKey) {
    return {
      ...local,
      localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
      financialCoreSummary: {
        status: "MISCONFIGURED" as ServiceConnectionStatus,
        dataOrigin: "MISCONFIGURED" as DataOrigin,
        detail: "FINANCIAL_CORE_TOKEN_SECRET e FINANCIAL_CORE_ADMIN_API_KEY ausentes no BFF.",
      },
      items: local.items.map((row) => ({
        ...row,
        financialCoreWallet: null as FinancialCoreWallet | null,
        financialCoreStatus: "MISCONFIGURED" as ServiceConnectionStatus,
      })),
    };
  }

  const enriched = await mapBounded(local.items, 4, async (row) => {
    const userId = String((row as { user_id?: unknown }).user_id ?? "");
    try {
      const fcWallet = await getWalletByOwner(userId, { mode: "admin", subject: actor.id });
      return { ...row, financialCoreWallet: fcWallet, financialCoreStatus: "CONNECTED" as ServiceConnectionStatus };
    } catch (err) {
      const status = err instanceof FinancialCoreAdapterError && err.code === "NOT_FOUND" ? "CONNECTED" : mapAdapterErrorToStatus(err);
      return { ...row, financialCoreWallet: null, financialCoreStatus: status as ServiceConnectionStatus };
    }
  });

  return {
    ...local,
    items: enriched,
    localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
    financialCoreSummary: {
      status: fcProbe.status,
      dataOrigin: "LIVE_FINANCIAL_CORE" as DataOrigin,
      detail: fcProbe.detail,
    },
  };
}

function recordFinancialQueryAudit(
  actor: AuthenticatedActor,
  ipHash: string,
  resourceType: string,
  resourceId: string,
  outcome: "SUCCESS" | "ERROR",
  detail?: string,
) {
  logAuditEvent(getDb(), {
    actorId: actor.id,
    actorRole: actor.role,
    sessionId: actor.sessionId,
    action: "ADMIN_FINANCIAL_CORE_QUERY",
    resourceType,
    resourceId,
    outcome,
    justification: detail,
    ipHash,
  });
}

export async function getAdminReconciliationHybrid(actor: AuthenticatedActor, ipHash: string) {
  const local = listReconciliationReports();
  try {
    const items = await listReconciliations(20, actor.id);
    recordFinancialQueryAudit(actor, ipHash, "financial_core_reconciliation", "latest", "SUCCESS");
    return {
      ...local,
      localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
      financialCore: {
        status: "CONNECTED" as ServiceConnectionStatus,
        dataOrigin: "LIVE_FINANCIAL_CORE" as DataOrigin,
        items,
        detail: "Relatórios reais consultados do Financial Core.",
      },
    };
  } catch (err) {
    const status = mapAdapterErrorToStatus(err);
    const info = errorDetail(err, "Reconciliação Financial Core indisponível.");
    recordFinancialQueryAudit(actor, ipHash, "financial_core_reconciliation", "latest", "ERROR", info.errorCode);
    return {
      ...local,
      localDataOrigin: "SIMULATED_PAM_LOCAL" as const,
      financialCore: {
        status,
        dataOrigin: status as DataOrigin,
        items: [] as FinancialCoreReconciliationReport[],
        detail: info.detail,
        errorCode: info.errorCode,
      },
    };
  }
}

export async function adminLookupWalletByOwner(actor: AuthenticatedActor, ownerId: string, ipHash: string) {
  try {
    const wallet = await getWalletByOwner(ownerId, { mode: "admin", subject: actor.id });
    recordFinancialQueryAudit(actor, ipHash, "financial_core_owner_wallet", ownerId, "SUCCESS");
    return { dataOrigin: "LIVE_FINANCIAL_CORE" as DataOrigin, wallet };
  } catch (err) {
    recordFinancialQueryAudit(actor, ipHash, "financial_core_owner_wallet", ownerId, "ERROR", errorDetail(err, "ERR").errorCode);
    throw err;
  }
}

export async function adminLookupWalletEntries(
  actor: AuthenticatedActor,
  walletId: string,
  opts: { cursor?: number; limit?: number },
  ipHash: string,
) {
  try {
    const page = await getWalletEntries(walletId, opts, { mode: "admin", subject: actor.id });
    recordFinancialQueryAudit(actor, ipHash, "financial_core_wallet_entries", walletId, "SUCCESS");
    return { dataOrigin: "LIVE_FINANCIAL_CORE" as DataOrigin, ...page };
  } catch (err) {
    recordFinancialQueryAudit(actor, ipHash, "financial_core_wallet_entries", walletId, "ERROR", errorDetail(err, "ERR").errorCode);
    throw err;
  }
}

export async function adminLookupTransaction(actor: AuthenticatedActor, txId: string, ipHash: string): Promise<{ dataOrigin: DataOrigin; transaction: FinancialCoreTransaction }> {
  try {
    const transaction = await getTransactionById(txId, actor.id);
    recordFinancialQueryAudit(actor, ipHash, "financial_core_transaction", txId, "SUCCESS");
    return { dataOrigin: "LIVE_FINANCIAL_CORE", transaction };
  } catch (err) {
    recordFinancialQueryAudit(actor, ipHash, "financial_core_transaction", txId, "ERROR", errorDetail(err, "ERR").errorCode);
    throw err;
  }
}

export async function adminLookupReservation(actor: AuthenticatedActor, resId: string, ipHash: string): Promise<{ dataOrigin: DataOrigin; reservation: FinancialCoreReservation }> {
  try {
    const reservation = await getReservationById(resId, actor.id);
    recordFinancialQueryAudit(actor, ipHash, "financial_core_reservation", resId, "SUCCESS");
    return { dataOrigin: "LIVE_FINANCIAL_CORE", reservation };
  } catch (err) {
    recordFinancialQueryAudit(actor, ipHash, "financial_core_reservation", resId, "ERROR", errorDetail(err, "ERR").errorCode);
    throw err;
  }
}

export const UUID_PARAM_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const OWNER_ID_PARAM_RE = /^[a-zA-Z0-9._:@-]{1,64}$/;

export function financialRouteErrorResponse(err: unknown): NextResponse {
  if (err instanceof FinancialCoreAdapterError) {
    return jsonError(err.httpStatus, err.code, err.message, {
      dataOrigin: mapAdapterErrorToStatus(err),
    });
  }
  return jsonError(502, "FINANCIAL_CORE_ERROR", "Erro ao consultar o Financial Core.", {
    dataOrigin: "UNAVAILABLE",
  });
}
