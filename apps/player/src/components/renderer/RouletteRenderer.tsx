import {
  EUROPEAN_ROULETTE_WHEEL_ORDER,
  computeRouletteTargetAngle,
  getRouletteColor,
  type PresentationPhase,
} from "@/lib/renderer/types";

export function RouletteRenderer({
  pocket,
  phase,
  reducedMotion,
}: {
  pocket: number;
  phase: PresentationPhase;
  reducedMotion: boolean;
}) {
  const safePocket = pocket >= 0 && pocket <= 36 ? pocket : 0;
  const color = getRouletteColor(safePocket);
  const angle = computeRouletteTargetAngle(safePocket);
  const rotation = phase === "TRANSITIONING" && !reducedMotion ? angle + 360 : angle;

  const wheelStyle = reducedMotion
    ? { transform: `rotate(-${angle}deg)` }
    : {
        transition: "transform 400ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        transform: `rotate(-${rotation}deg)`,
        transformOrigin: "100px 100px",
      };

  const badgeFill =
    color === "GREEN" ? "var(--success)" : color === "RED" ? "var(--destructive)" : "var(--muted)";

  return (
    <div className="flex flex-col items-center gap-3">
      <svg
        role="img"
        aria-label={`Roleta experimental parada exatamente na casa ${safePocket} (${color})`}
        viewBox="0 0 200 200"
        className="h-44 w-44"
      >
        <title>Roleta Europeia Experimental — Casa {safePocket}</title>
        <polygon points="100,4 94,16 106,16" fill="var(--primary)" />
        <g style={wheelStyle}>
          <circle cx="100" cy="100" r="82" fill="var(--card)" stroke="var(--border)" strokeWidth="3" />
          {EUROPEAN_ROULETTE_WHEEL_ORDER.map((num, idx) => {
            const theta = ((idx * 360) / EUROPEAN_ROULETTE_WHEEL_ORDER.length - 90) * (Math.PI / 180);
            const x = 100 + Math.cos(theta) * 68;
            const y = 100 + Math.sin(theta) * 68;
            const c = getRouletteColor(num);
            const tickFill =
              c === "GREEN" ? "var(--success)" : c === "RED" ? "var(--destructive)" : "var(--muted-foreground)";
            return <circle key={num} cx={x} cy={y} r={num === safePocket ? 5.5 : 3} fill={tickFill} />;
          })}
        </g>
        <circle cx="100" cy="100" r="34" fill={badgeFill} stroke="var(--border)" strokeWidth="2" />
        <text
          x="100"
          y="106"
          textAnchor="middle"
          fill="var(--foreground)"
          fontSize="18"
          fontWeight="600"
          fontFamily="var(--font-mono)"
        >
          {safePocket}
        </text>
      </svg>
      <span className="font-mono text-sm font-semibold text-[var(--foreground)]">
        Casa: {safePocket} ({color})
      </span>
    </div>
  );
}
