"use client";

// Primitivas compartilhadas do Design Lab. Só ESTRUTURA e comportamento:
// cada proposta define a aparência em seu próprio CSS (escopo .pa / .pb / .pc).
import { Check, Heart, Play, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { BRAND } from "@/config/brand";
import type { LabGame } from "../data";
import { useLab } from "../state";
import { usePathname } from "next/navigation";
import { gameHref, rememberScroll } from "@/lib/navigation/game-return";

const REDUCED = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function FavButton({ game, className }: { game: LabGame; className?: string }) {
  const { isFavorite, toggleFavorite, notify } = useLab();
  const ref = useRef<HTMLButtonElement>(null);
  const on = isFavorite(game.id);
  return (
    <button
      ref={ref}
      type="button"
      className={cn("lab-fav", className)}
      aria-pressed={on}
      aria-label={on ? `Remover ${game.title} dos favoritos` : `Favoritar ${game.title}`}
      onClick={(e) => {
        e.stopPropagation();
        const added = toggleFavorite(game.id);
        notify(added ? `${game.title} adicionado aos favoritos` : `${game.title} removido dos favoritos`);
        if (!REDUCED()) {
          ref.current?.animate(
            [{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }],
            { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" },
          );
        }
      }}
    >
      <Heart aria-hidden size={18} strokeWidth={1.75} fill={on ? "currentColor" : "none"} />
    </button>
  );
}

export interface CoverOverride {
  src: string;
  srcSet?: string | null;
  alt?: string;
  licenseRef?: string;
}

/** Capa 4:5 padronizada (nunca esticada: object-fit cover + aspect-ratio reservado = CLS 0). */
const CARD_GLOW_BY_ID: Record<string, [string, string]> = {
  "obsidian-bull": ["rgba(138, 82, 28, 0.92)", "rgba(38, 22, 8, 0.98)"],
  "jade-hare": ["rgba(26, 98, 78, 0.92)", "rgba(10, 36, 28, 0.98)"],
  "guardian-lynx": ["rgba(122, 74, 30, 0.92)", "rgba(30, 20, 12, 0.98)"],
  "imperial-tiger": ["rgba(154, 68, 22, 0.92)", "rgba(44, 18, 6, 0.98)"],
  "lunar-rabbit": ["rgba(56, 68, 96, 0.92)", "rgba(18, 22, 34, 0.98)"],
  slots_3x1: ["rgba(96, 72, 46, 0.92)", "rgba(26, 22, 18, 0.98)"],
  roulette_eu: ["rgba(132, 30, 36, 0.92)", "rgba(40, 10, 12, 0.98)"],
  dice: ["rgba(110, 78, 42, 0.92)", "rgba(28, 20, 12, 0.98)"],
  coinflip: ["rgba(84, 72, 58, 0.92)", "rgba(24, 22, 20, 0.98)"],
  "aviador-esmeralda": ["rgba(148, 78, 24, 0.92)", "rgba(38, 20, 8, 0.98)"],
  plinko: ["rgba(104, 70, 34, 0.92)", "rgba(26, 18, 10, 0.98)"],
  limbo: ["rgba(126, 64, 28, 0.92)", "rgba(34, 16, 8, 0.98)"],
  mines: ["rgba(132, 74, 24, 0.92)", "rgba(32, 18, 8, 0.98)"],
  wheel: ["rgba(138, 88, 32, 0.92)", "rgba(36, 22, 8, 0.98)"],
  jackpot: ["rgba(146, 92, 30, 0.92)", "rgba(40, 24, 8, 0.98)"],
  "arcade-plinko": ["rgba(110, 74, 34, 0.92)", "rgba(26, 18, 10, 0.98)"],
  "arcade-lines": ["rgba(138, 84, 28, 0.92)", "rgba(34, 20, 8, 0.98)"],
  "arcade-ways": ["rgba(126, 76, 30, 0.92)", "rgba(30, 18, 10, 0.98)"],
  "arcade-cluster": ["rgba(124, 36, 52, 0.92)", "rgba(36, 12, 18, 0.98)"],
  "arcade-scatter": ["rgba(46, 62, 114, 0.92)", "rgba(14, 20, 40, 0.98)"],
  "arcade-parol-nights": ["rgba(142, 88, 30, 0.92)", "rgba(32, 20, 10, 0.98)"],
};

export function Cover({
  game,
  sizes,
  priority = false,
  eager = false,
  className,
  coverOverride,
  showTitleOverlay = false,
}: {
  game: LabGame;
  sizes: string;
  priority?: boolean;
  eager?: boolean;
  className?: string;
  coverOverride?: CoverOverride;
  showTitleOverlay?: boolean;
}) {
  const [glowMid, glowDeep] = CARD_GLOW_BY_ID[game.id] ?? ["rgba(122, 74, 30, 0.92)", "rgba(24, 16, 10, 0.98)"];
  return (
    <span
      className={cn("lab-cover", showTitleOverlay && "lab-cover-titled", className)}
      data-cms-cover={coverOverride ? "1" : undefined}
      style={
        showTitleOverlay
          ? ({ "--card-glow-mid": glowMid, "--card-glow-deep": glowDeep } as React.CSSProperties)
          : undefined
      }
    >
      <img
        src={coverOverride?.src ?? game.imageSrc}
        srcSet={coverOverride ? coverOverride.srcSet || undefined : game.webpSrcSet || undefined}
        sizes={sizes}
        width={480}
        height={600}
        alt=""
        loading={priority || eager ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "auto"}
      />
      {showTitleOverlay ? (
        <span className="lab-cover-titlebar" aria-hidden="true">
          <span className="lab-cover-title">{game.title}</span>
        </span>
      ) : null}
    </span>
  );
}

/** Card de jogo: botão que abre a ficha + favorito irmão (sem botão dentro de botão). */
export function GameCard({
  game,
  sizes,
  priority,
  eager,
  className,
  coverOverride,
}: {
  game: LabGame;
  sizes: string;
  priority?: boolean;
  eager?: boolean;
  className?: string;
  meta?: boolean;
  coverOverride?: CoverOverride;
}) {
  const { openGame } = useLab();
  return (
    <div className={cn("lab-card", className)}>
      <button type="button" className="lab-card-hit" onClick={() => openGame(game)}>
        <Cover game={game} sizes={sizes} priority={priority} eager={eager} coverOverride={coverOverride} showTitleOverlay />
        <span className="sr-only">{game.title} · {game.categoryLabel} — abrir ficha</span>
      </button>
      <FavButton game={game} />
    </div>
  );
}

function useDialogFocus(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("[data-autofocus],button,a,input")?.focus();
    return () => prev?.focus?.();
  }, [open]);
  return ref;
}

export function Dialog({
  open,
  onClose,
  label,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useDialogFocus(open);
  if (!open) return null;
  return (
    <div className="lab-dialog-root">
      <button type="button" className="lab-scrim" aria-label="Fechar" tabIndex={-1} onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label} className={cn("lab-dialog", className)}>
        {children}
      </div>
    </div>
  );
}

export function GameSheet() {
  const { selected, closeGame, queryString: qs } = useLab();
  const pathname = usePathname();
  const from = qs ? `${pathname}?${qs}` : pathname;
  return (
    <Dialog open={!!selected} onClose={closeGame} label={selected ? `Ficha de ${selected.title}` : "Ficha"} className="lab-sheet">
      {selected ? (
        <>
          <Cover game={selected} sizes="(max-width: 640px) 40vw, 240px" priority className="lab-sheet-cover" />
          <div className="lab-sheet-body">
            <p className="lab-sheet-kicker">{selected.categoryLabel}</p>
            <h2 className="lab-sheet-title">{selected.title}</h2>
            <p className="lab-sheet-text">
              Demonstração com créditos FCRED em ambiente de homologação. Sem dinheiro real.
            </p>
            <div className="lab-sheet-actions">
              <a className="lab-btn lab-btn-primary" href={gameHref(selected.href, from)} onClick={() => rememberScroll(from)}>
                <Play aria-hidden size={18} strokeWidth={1.75} /> Abrir demonstração
              </a>
              <FavButton game={selected} className="lab-fav-inline" />
            </div>
          </div>
          <button type="button" className="lab-icon-btn lab-sheet-close" aria-label="Fechar ficha" onClick={closeGame}>
            <X aria-hidden size={20} strokeWidth={1.75} />
          </button>
        </>
      ) : null}
    </Dialog>
  );
}

export function Toast() {
  const { toast } = useLab();
  return (
    <div className="lab-toast-region" role="status" aria-live="polite">
      {toast ? (
        <div className="lab-toast" key={toast}>
          <Check aria-hidden size={16} strokeWidth={2} /> {toast}
        </div>
      ) : null}
    </div>
  );
}

export function LabStrip() {
  const { canonical } = useLab();
  if (canonical) {
    return (
      <div className="lab-strip" role="note">
        <span className="lab-strip-long">Homologação {BRAND.name} · créditos FCRED · sem dinheiro real</span>
        <span className="lab-strip-short">Homologação · FCRED · sem dinheiro real</span>
      </div>
    );
  }
  return (
    <div className="lab-strip">
      <span className="lab-strip-long">Homologação · protótipo de design · dados sintéticos · sem dinheiro real</span>
      <span className="lab-strip-short">Homologação · dados sintéticos</span>
      <Link href="/design-lab">Voltar ao Design Lab</Link>
    </div>
  );
}

export function Toggle({ label, hint, defaultOn = false }: { label: string; hint?: string; defaultOn?: boolean }) {
  const id = useId();
  return (
    <div className="lab-row">
      <div className="lab-row-text">
        <label htmlFor={id} className="lab-row-label">{label}</label>
        {hint ? <p className="lab-row-hint" id={`${id}-h`}>{hint}</p> : null}
      </div>
      <input id={id} type="checkbox" role="switch" className="lab-switch" defaultChecked={defaultOn} aria-describedby={hint ? `${id}-h` : undefined} />
    </div>
  );
}

export function Field({
  label,
  type = "text",
  defaultValue,
  autoComplete,
  hint,
  error,
  inputMode,
}: {
  label: string;
  type?: string;
  defaultValue?: string;
  autoComplete?: string;
  hint?: string;
  error?: string;
  inputMode?: "numeric" | "email" | "text";
}) {
  const id = useId();
  return (
    <div className="lab-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-d` : undefined}
      />
      {error ? (
        <p id={`${id}-d`} className="lab-field-error">{error}</p>
      ) : hint ? (
        <p id={`${id}-d`} className="lab-field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="lab-empty">
      <p className="lab-empty-title">{title}</p>
      <p className="lab-empty-text">{text}</p>
      {action}
    </div>
  );
}
