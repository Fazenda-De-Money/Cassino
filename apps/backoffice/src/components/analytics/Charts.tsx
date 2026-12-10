"use client";

/** Barras horizontais acessíveis (lista com valores em texto; a barra é só reforço visual). */
export function BarList({ label, rows, unit = "" }: { label: string; rows: { key: string; value: number | null; note?: string }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  if (!rows.length) return <p className="text-sm text-[var(--muted-foreground)]">Sem dados no período.</p>;
  return (
    <ul aria-label={label} className="space-y-2">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="flex justify-between gap-2">
            <span className="truncate font-mono text-xs">{r.key}</span>
            <span className="font-mono text-xs">{r.value === null ? (r.note ?? "suprimido") : `${r.value.toLocaleString("pt-BR")}${unit}`}</span>
          </div>
          <div aria-hidden="true" className="mt-1 h-2 rounded bg-[var(--muted)]">
            <div className="h-2 rounded bg-[var(--primary)]" style={{ width: `${r.value === null ? 0 : Math.max(2, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Série diária em SVG com tabela equivalente para leitores de tela. */
export function DailySeries({ rows }: { rows: { day: string; sessions: number; pageViews: number }[] }) {
  if (!rows.length) return <p className="text-sm text-[var(--muted-foreground)]">Sem dados no período.</p>;
  const max = Math.max(1, ...rows.map((r) => r.pageViews));
  const w = 600;
  const h = 140;
  const bw = w / rows.length;
  return (
    <figure>
      <svg role="img" aria-label="Visualizações e sessões por dia" viewBox={`0 0 ${w} ${h + 18}`} className="h-44 w-full">
        {rows.map((r, i) => {
          const pv = (r.pageViews / max) * h;
          const ss = (r.sessions / max) * h;
          return (
            <g key={r.day}>
              <rect x={i * bw + bw * 0.15} y={h - pv} width={bw * 0.35} height={pv} fill="var(--primary)" />
              <rect x={i * bw + bw * 0.5} y={h - ss} width={bw * 0.35} height={ss} fill="var(--muted-foreground)" />
              {rows.length <= 14 ? <text x={i * bw + bw / 2} y={h + 14} fontSize="10" textAnchor="middle" fill="currentColor">{r.day.slice(5)}</text> : null}
            </g>
          );
        })}
      </svg>
      <figcaption className="text-xs text-[var(--muted-foreground)]">■ visualizações · ■ sessões (cinza)</figcaption>
      <table className="sr-only">
        <caption>Série diária</caption>
        <thead><tr><th>Dia</th><th>Visualizações</th><th>Sessões</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.day}><td>{r.day}</td><td>{r.pageViews}</td><td>{r.sessions}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
