"use client";

import { useCallback, useEffect, useState } from "react";
import { BarList, DailySeries } from "@/components/analytics/Charts";
import { ReportsPanel } from "@/components/analytics/ReportsPanel";
import { AppShell } from "@/components/layout/AppShell";
import { AlertBanner, Badge, Button, Input, KpiCard, SectionPanel, Skeleton } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import { capabilityPermission } from "@/lib/cms/capabilities";
import type { AuthenticatedActor } from "@/lib/types";

type Preset = "today" | "yesterday" | "7d" | "30d" | "custom";
type Top = { route: string; views: number | null; sessions: number | null; suppressed: boolean };

interface Summary {
  totals: { visitorDays: number; sessions: number; pageViews: number; demoOpens: number; avgSessionSec: number | null };
  series: { day: string; sessions: number; pageViews: number }[];
  topPages: Top[];
  topDemos: Top[];
  devices: { device: string; sessions: number | null }[];
  performance: { route: string; metric: string; samples: number; p50: number | null; p75: number | null; p95: number | null; suppressed: boolean }[];
  errors: { kind: string; target: string; status: number; count: number }[];
  rejections: { reason: string; count: number }[];
  authFailures: { day: string; action: string; count: number }[];
  availability: { service: string; samples: number; availabilityPct: number | null }[];
  meta: { lastUpdated: string | null; lastEventAt: string | null; dataOrigin: "LOCAL_TELEMETRY" | "NO_DATA"; kAnonymity: number; timezone: string };
}

interface Monitoring {
  checkedAt: string;
  services: { service: string; label: string; status: "HEALTHY" | "DEGRADED" | "UNAVAILABLE" | "UNKNOWN"; latencyMs: number | null }[];
}

interface ObsSnapshot {
  generatedAt: string;
  process: { rssMb: number; heapUsedMb: number; loadAvg1m: number };
  db: { activeSessions: number; analyticsEventsTotal: number };
  http: { requestsTotal: number; errorRatePct: number; p50Ms: number; p95Ms: number; p99Ms: number };
  alerts: { code: string; severity: "critical" | "warning"; target: string; detail: string }[];
}

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Hoje" },
  { key: "yesterday", label: "Ontem" },
  { key: "7d", label: "Últimos 7 dias" },
  { key: "30d", label: "Últimos 30 dias" },
  { key: "custom", label: "Intervalo" },
];
const STATUS_TONE = { HEALTHY: "success", DEGRADED: "warning", UNAVAILABLE: "danger", UNKNOWN: "neutral" } as const;
const STATUS_LABEL: Record<Monitoring["services"][number]["status"], string> = {
  HEALTHY: "Saudável",
  DEGRADED: "Degradado",
  UNAVAILABLE: "Indisponível",
  UNKNOWN: "Sem leitura",
};
const TARGET: Record<string, number> = { LCP: 2500, INP: 200, CLS: 0.05, TTFB: 800, FCP: 1800 };
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR") : "—");
const top = (rows: Top[], k: number) => rows.map((r) => ({ key: r.route, value: r.views, note: `Suprimido por privacidade (< ${k} sessões)` }));

function Dashboard({ actor }: { actor: AuthenticatedActor }) {
  const [preset, setPreset] = useState<Preset>("7d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("range=7d");
  const [data, setData] = useState<Summary | null>(null);
  const [mon, setMon] = useState<Monitoring | null>(null);
  const [obs, setObs] = useState<ObsSnapshot | null>(null);
  const [error, setError] = useState<{ kind: "error" | "unavailable"; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, m, o] = await Promise.all([
        apiFetch<Summary>(`/api/v1/admin/analytics/summary?${query}`),
        apiFetch<Monitoring>("/api/v1/admin/analytics/monitoring").catch(() => null),
        apiFetch<ObsSnapshot>("/api/v1/admin/observability/metrics").catch(() => null),
      ]);
      setData(s);
      setMon(m);
      setObs(o);
    } catch (err) {
      setData(null);
      if (err instanceof ApiClientError && err.status >= 500) setError({ kind: "unavailable", text: "Base de analytics indisponível no momento." });
      else setError({ kind: "error", text: err instanceof ApiClientError ? err.message : "Falha ao carregar indicadores." });
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  function apply(p: Preset) {
    setPreset(p);
    if (p !== "custom") setQuery(`range=${p}`);
  }

  const k = data?.meta.kAnonymity ?? 5;
  const canExport = actor.permissions.includes(capabilityPermission("reports.export"));
  const empty = data && data.meta.dataOrigin === "NO_DATA";

  return (
    <div className="space-y-6">
      <AlertBanner
        kind="info"
        title="Telemetria agregada do ambiente demonstrativo local"
        detail="Indicadores calculados apenas de eventos persistidos (sem rastreamento individual, sem fingerprinting, sem dados financeiros). Buckets com menos de 5 sessões são suprimidos."
      />

      <SectionPanel title="Período" subtitle={`Fuso ${data?.meta.timezone ?? "America/Sao_Paulo"}`}>
        <div className="flex flex-wrap items-end gap-2" role="group" aria-label="Filtro de período">
          {PRESETS.map((p) => (
            <Button key={p.key} variant={preset === p.key ? "primary" : "secondary"} aria-pressed={preset === p.key} onClick={() => apply(p.key)}>{p.label}</Button>
          ))}
          {preset === "custom" ? (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(`range=custom&from=${from}&to=${to}`); }}>
              <label className="text-sm">De<Input type="date" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
              <label className="text-sm">Até<Input type="date" required value={to} onChange={(e) => setTo(e.target.value)} /></label>
              <Button type="submit">Aplicar</Button>
            </form>
          ) : null}
        </div>
        <p className="mt-3 text-xs text-[var(--muted-foreground)]">
          Origem:{" "}
          <Badge tone={data?.meta.dataOrigin === "LOCAL_TELEMETRY" ? "success" : "neutral"}>
            {data?.meta.dataOrigin === "LOCAL_TELEMETRY"
              ? "Telemetria local agregada"
              : data?.meta.dataOrigin === "NO_DATA"
                ? "Sem dados no período"
                : "Indisponível"}
          </Badge>{" "}
          · Última atualização: {fmt(data?.meta.lastUpdated ?? null)} · Último evento: {fmt(data?.meta.lastEventAt ?? null)}
        </p>
      </SectionPanel>

      {loading ? <div aria-live="polite" aria-label="Carregando indicadores" className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div> : null}
      {error ? <AlertBanner kind={error.kind === "unavailable" ? "warning" : "error"} title={error.kind === "unavailable" ? "Dados indisponíveis" : "Erro ao carregar"} detail={error.text} /> : null}
      {empty && !loading ? <AlertBanner kind="info" title="Sem eventos no período" detail="Nenhuma telemetria foi registrada neste intervalo. Os gráficos não são preenchidos com valores estimados." /> : null}

      {data && !loading && !empty ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard label="Visitantes (soma diária)" value={data.totals.visitorDays.toLocaleString("pt-BR")} hint="Distintos por dia; não somam pessoas únicas" />
            <KpiCard label="Sessões" value={data.totals.sessions.toLocaleString("pt-BR")} />
            <KpiCard label="Visualizações de página" value={data.totals.pageViews.toLocaleString("pt-BR")} />
            <KpiCard label="Demos abertas" value={data.totals.demoOpens.toLocaleString("pt-BR")} />
            <KpiCard label="Sessão média" value={data.totals.avgSessionSec === null ? "—" : `${data.totals.avgSessionSec}s`} />
          </div>
          <SectionPanel title="Tráfego diário"><DailySeries rows={data.series} /></SectionPanel>
          <div className="grid gap-6 lg:grid-cols-3">
            <SectionPanel title="Páginas mais acessadas"><BarList label="Páginas mais acessadas" rows={top(data.topPages, k)} /></SectionPanel>
            <SectionPanel title="Demonstrações mais acessadas"><BarList label="Demonstrações mais acessadas" rows={top(data.topDemos, k)} /></SectionPanel>
            <SectionPanel title="Dispositivos (sessões)"><BarList label="Dispositivos" rows={data.devices.map((d) => ({ key: d.device, value: d.sessions, note: `Suprimido por privacidade (< ${k} sessões)` }))} /></SectionPanel>
          </div>
          <SectionPanel title="Tempo de carregamento (p50 / p75 / p95)" subtitle="Metas: LCP ≤ 2,5 s · INP ≤ 200 ms · CLS ≤ 0,05">
            {data.performance.length ? (
              <div className="overflow-x-auto" tabIndex={0} aria-label="Tabela de desempenho">
                <table className="w-full text-left text-sm">
                  <thead><tr><th scope="col">Rota</th><th scope="col">Métrica</th><th scope="col">Amostras</th><th scope="col">p50</th><th scope="col">p75</th><th scope="col">p95</th><th scope="col">Meta (p75)</th></tr></thead>
                  <tbody>{data.performance.map((p) => (
                    <tr key={`${p.route}-${p.metric}`} className="border-t"><td className="font-mono text-xs">{p.route}</td><td>{p.metric}</td><td className="tabular-nums">{p.samples}</td><td className="tabular-nums">{p.p50 ?? `Suprimido (< ${k})`}</td><td className="tabular-nums">{p.p75 ?? `Suprimido (< ${k})`}</td><td className="tabular-nums">{p.p95 ?? `Suprimido (< ${k})`}</td>
                      <td>{TARGET[p.metric] === undefined || p.p75 === null ? "Indisponível" : <Badge tone={p.p75 <= TARGET[p.metric] ? "success" : "danger"}>{p.p75 <= TARGET[p.metric] ? "Dentro da meta" : "Acima da meta"}</Badge>}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="text-sm text-[var(--muted-foreground)]">Sem amostras de performance.</p>}
          </SectionPanel>
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionPanel title="Erros por rota / endpoint"><BarList label="Erros" rows={data.errors.map((e) => ({ key: `${e.kind} ${e.target}${e.status ? ` ${e.status}` : ""}`, value: e.count }))} /></SectionPanel>
            <SectionPanel title="Falhas de autenticação (agregado PAM)"><BarList label="Falhas de autenticação" rows={Object.entries(data.authFailures.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.action]: (acc[r.action] ?? 0) + r.count }), {})).map(([key, value]) => ({ key, value }))} /></SectionPanel>
          </div>
          {data.rejections.length ? <p className="text-xs text-[var(--muted-foreground)]">Eventos rejeitados na validação: {data.rejections.map((r) => `${r.reason} ${r.count}`).join(" · ")}</p> : null}
        </>
      ) : null}

      <SectionPanel title="Disponibilidade dos serviços" subtitle={mon ? `Verificado em ${fmt(mon.checkedAt)}` : "Monitoramento indisponível"} action={<Button variant="secondary" onClick={() => void load()}>Atualizar</Button>}>
        {mon ? (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {mon.services.map((s) => {
              const av = data?.availability.find((a) => a.service === s.service);
              return (
                <li key={s.service} className="rounded-md border p-3 text-sm">
                  <div className="flex items-center justify-between gap-2"><span className="font-medium">{s.label}</span><Badge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge></div>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">Latência {s.latencyMs ?? "—"} ms · Disponibilidade no período {av?.availabilityPct ?? "—"}{av?.availabilityPct !== null && av ? "%" : ""} ({av?.samples ?? 0} amostras)</p>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-[var(--muted-foreground)]">Sem leitura de saúde.</p>}
      </SectionPanel>

      <SectionPanel
        title="Observabilidade e alertas locais"
        subtitle={obs ? `Coletado em ${fmt(obs.generatedAt)}` : "Telemetria de processo indisponível"}
        action={<Button variant="secondary" onClick={() => void load()}>Atualizar</Button>}
      >
        {obs ? (
          <div className="space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard label="Memória RSS" value={`${obs.process.rssMb} MB`} />
              <KpiCard label="Carga CPU (1m)" value={String(obs.process.loadAvg1m)} />
              <KpiCard label="HTTP p50 / p95 / p99" value={`${obs.http.p50Ms} / ${obs.http.p95Ms} / ${obs.http.p99Ms} ms`} />
              <KpiCard label="Sessões PAM ativas" value={String(obs.db.activeSessions)} />
            </div>
            {obs.alerts.length ? (
              <ul className="space-y-1">
                {obs.alerts.map((a) => (
                  <li key={`${a.code}-${a.target}`} className="flex items-center gap-2 rounded border p-2">
                    <Badge tone={a.severity === "critical" ? "danger" : "warning"}>{a.code}</Badge>
                    <span>{a.target}: {a.detail}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-xs text-[var(--muted-foreground)]">Nenhum alerta local ativo (erros 5xx: {obs.http.errorRatePct}%).</p>}
          </div>
        ) : <p className="text-sm text-[var(--muted-foreground)]">Sem leitura de métricas de processo.</p>}
      </SectionPanel>

      <SectionPanel title="Relatórios operacionais" subtitle="Sem relatórios por jogador, de perdas ou de resultados">
        <ReportsPanel query={query} canExport={canExport} />
      </SectionPanel>
    </div>
  );
}

export default function BackofficeReportsPage() {
  return <AppShell mode="backoffice" title="Analytics, monitoramento e relatórios">{(actor) => <Dashboard actor={actor} />}</AppShell>;
}
