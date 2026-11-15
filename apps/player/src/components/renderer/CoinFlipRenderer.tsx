import type { PresentationPhase } from "@/lib/renderer/types";

export function CoinFlipRenderer({
  side,
  phase,
  reducedMotion,
}: {
  side: "CARA" | "COROA";
  phase: PresentationPhase;
  reducedMotion: boolean;
}) {
  const style = reducedMotion
    ? undefined
    : {
        transition: "transform 260ms ease-out",
        transform: phase === "TRANSITIONING" ? "scale(0.92)" : "scale(1)",
      };

  return (
    <div className="flex flex-col items-center gap-3">
      <svg
        role="img"
        aria-label={`Moeda experimental exibindo ${side} (${phase})`}
        viewBox="0 0 120 120"
        className="h-28 w-28"
        style={style}
      >
        <title>Moeda experimental: {side}</title>
        <circle
          cx="60"
          cy="60"
          r="50"
          fill="var(--muted)"
          stroke={side === "CARA" ? "var(--primary)" : "var(--warning)"}
          strokeWidth="4"
        />
        <circle cx="60" cy="60" r="40" fill="none" stroke="var(--border)" strokeWidth="1.5" />
        <text
          x="60"
          y="65"
          textAnchor="middle"
          fill="var(--foreground)"
          fontSize="16"
          fontWeight="600"
          fontFamily="var(--font-mono)"
        >
          {side}
        </text>
      </svg>
      <span className="font-mono text-sm font-semibold text-[var(--foreground)]">Face exibida: {side}</span>
    </div>
  );
}
