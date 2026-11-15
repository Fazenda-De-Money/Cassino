import type { PresentationPhase } from "@/lib/renderer/types";

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export function DiceRenderer({
  face,
  phase,
  reducedMotion,
}: {
  face: number;
  phase: PresentationPhase;
  reducedMotion: boolean;
}) {
  const safeFace = face >= 1 && face <= 6 ? face : 1;
  const pips = PIP_POSITIONS[safeFace];
  const transitionStyle = reducedMotion
    ? undefined
    : {
        transition: "transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        transform: phase === "TRANSITIONING" ? "rotate(180deg) scale(0.95)" : "rotate(0deg) scale(1)",
      };

  return (
    <div className="flex flex-col items-center gap-3">
      <svg
        role="img"
        aria-label={`Dado experimental exibindo face ${safeFace} (${phase})`}
        viewBox="0 0 100 100"
        className="h-28 w-28"
        style={transitionStyle}
      >
        <title>Face {safeFace} do dado experimental</title>
        <rect
          x="6"
          y="6"
          width="88"
          height="88"
          rx="14"
          fill="var(--card)"
          stroke="var(--primary)"
          strokeWidth="3"
        />
        {pips.map(([cx, cy], idx) => (
          <circle key={idx} cx={cx} cy={cy} r="7.5" fill="var(--foreground)" />
        ))}
      </svg>
      <span className="font-mono text-sm font-semibold tabular-nums text-[var(--foreground)]">
        Face exibida: {safeFace}
      </span>
    </div>
  );
}
