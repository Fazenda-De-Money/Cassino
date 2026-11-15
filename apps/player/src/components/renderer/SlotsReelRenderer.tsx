import type { PresentationPhase } from "@/lib/renderer/types";

const SYMBOL_LABELS: Record<string, { short: string; name: string }> = {
  SEVEN: { short: "7", name: "Sete" },
  DIAMOND: { short: "DIA", name: "Diamante" },
  BELL: { short: "SIN", name: "Sino" },
  BAR: { short: "BAR", name: "Barra" },
  LEMON: { short: "LIM", name: "Limão" },
  CHERRY: { short: "CER", name: "Cereja" },
};

export function SlotsReelRenderer({
  symbols,
  phase,
  reducedMotion,
}: {
  symbols: [string, string, string];
  phase: PresentationPhase;
  reducedMotion: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div
        role="group"
        aria-label={`Rolos da máquina 3x1 exibindo ${symbols.join(", ")}`}
        className="grid grid-cols-3 gap-3"
      >
        {symbols.map((symbol, idx) => {
          const meta = SYMBOL_LABELS[symbol] ?? { short: symbol.slice(0, 3), name: symbol };
          return (
            <div
              key={`${idx}-${symbol}`}
              className="flex h-24 w-24 flex-col items-center justify-center rounded-md border border-[var(--border)] bg-[var(--card)] p-2"
              style={
                reducedMotion
                  ? undefined
                  : {
                      transition: `transform ${140 + idx * 70}ms ease-out`,
                      transform: phase === "TRANSITIONING" ? "translateY(-4px)" : "translateY(0)",
                    }
              }
            >
              <span className="font-mono text-xl font-semibold text-[var(--primary)]">{meta.short}</span>
              <span className="mt-1 text-xs text-[var(--muted-foreground)]">{meta.name}</span>
            </div>
          );
        })}
      </div>
      <span className="font-mono text-xs text-[var(--foreground)]">Combinação exata: {symbols.join(" | ")}</span>
    </div>
  );
}
