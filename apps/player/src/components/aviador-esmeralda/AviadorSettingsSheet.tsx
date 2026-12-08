"use client";

import { Eye, ShieldCheck, Volume2, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import type { AviadorSeedReveal } from "@/lib/aviador/contracts";
import { formatMultiplierX100 } from "@/lib/aviador/flight-math";
import type { AviadorHistoryEntry } from "@/lib/aviador/use-aviador-game";
import { cn } from "@/lib/cn";
import { formatFcredMinor } from "@/lib/format/fcred";
import styles from "./AviadorEsmeralda.module.css";

export interface AviadorSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  seed: { serverSeedHash: string; clientSeed: string } | null;
  lastNonce: number | null;
  reveal: (AviadorSeedReveal & { hashMatches: boolean | null }) | null;
  revealing: boolean;
  canReveal: boolean;
  onReveal: () => void;
  history: readonly AviadorHistoryEntry[];
}

function Toggle({ label, on, onToggle, icon }: { label: string; on: boolean; onToggle: () => void; icon: React.ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onToggle} className={styles.toggleRow}>
      <span className="inline-flex items-center gap-2">
        {icon}
        {label}
      </span>
      <span className={cn(styles.switch, on && styles.switchOn)} aria-hidden="true" />
    </button>
  );
}

export function AviadorSettingsSheet(props: AviadorSettingsSheetProps) {
  const { open, onClose } = props;
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={styles.sheetBackdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.sheet} data-testid="aviador-settings">
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className={styles.sheetTitle}>
            Ajustes e regras
          </h2>
          <button ref={closeRef} type="button" onClick={onClose} className={styles.circleBtn} aria-label="Fechar ajustes">
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <div className={styles.sheetSection}>
          <Toggle
            label="Som"
            on={props.soundEnabled}
            onToggle={props.onToggleSound}
            icon={<Volume2 aria-hidden="true" className="h-4 w-4 text-[#e5b54d]" />}
          />
          <Toggle
            label="Movimento reduzido"
            on={props.reducedMotion}
            onToggle={props.onToggleReducedMotion}
            icon={<Eye aria-hidden="true" className="h-4 w-4 text-[#e5b54d]" />}
          />
        </div>

        <div className={styles.sheetSection}>
          <h3 className={styles.sheetHeading}>Como funciona</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-[rgba(243,247,242,0.88)]">
            <li>Escolha o valor e toque em Apostar: o avião decola em 1,00× e o multiplicador sobe com o tempo.</li>
            <li>Toque em Retirar antes do fim do voo para receber aposta × multiplicador. O cash-out vale a partir de 1,01×.</li>
            <li>No modo Auto, o cash-out acontece sozinho quando o voo alcança o alvo escolhido. Não há apostas automáticas em sequência.</li>
            <li>O ponto de queda é sorteado pelo Game Engine na decolagem e só é revelado no fim do voo. O relógio do voo e a decisão do cash-out são do servidor.</li>
            <li>Retorno teórico de no máximo 96%, qualquer que seja a estratégia de cash-out; teto de 9.600,00×. Cerca de 5% dos voos terminam em 1,00×.</li>
          </ul>
          <p className="mt-2 text-xs text-[rgba(243,247,242,0.7)]">
            Laboratório CORE_ZERO com créditos fictícios FCRED. Não há dinheiro real, depósito ou saque.
          </p>
        </div>

        <div className={styles.sheetSection}>
          <h3 className={cn(styles.sheetHeading, "inline-flex items-center gap-1.5")}>
            <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            Justiça comprovável
          </h3>
          {props.seed ? (
            <dl className="space-y-1.5">
              <div>
                <dt className="text-xs text-[rgba(243,247,242,0.7)]">Hash da semente do servidor (compromisso)</dt>
                <dd className={styles.mono} data-testid="aviador-seed-hash">
                  {props.seed.serverSeedHash}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[rgba(243,247,242,0.7)]">Semente do cliente</dt>
                <dd className={styles.mono}>{props.seed.clientSeed}</dd>
              </div>
              {props.lastNonce !== null ? (
                <div>
                  <dt className="text-xs text-[rgba(243,247,242,0.7)]">Nonce do último voo</dt>
                  <dd className={styles.mono}>{props.lastNonce}</dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <p className="text-sm text-[rgba(243,247,242,0.75)]">Sessão do Game Engine ainda não iniciada.</p>
          )}
          <button
            type="button"
            className={cn(styles.sheetBtn, "mt-3 w-full")}
            onClick={props.onReveal}
            disabled={!props.canReveal || props.revealing}
          >
            {props.revealing ? "Revelando…" : "Revelar semente e trocar por uma nova"}
          </button>
          <p className="mt-1.5 text-xs text-[rgba(243,247,242,0.65)]">
            A revelação fica bloqueada durante um voo. Depois dela, os voos seguintes usam um novo compromisso.
          </p>
          {props.reveal ? (
            <div className="mt-3 space-y-1.5 rounded-xl border border-[rgba(229,181,77,0.45)] p-2.5" data-testid="aviador-reveal">
              <p className="text-xs text-[rgba(243,247,242,0.7)]">Semente revelada</p>
              <p className={styles.mono}>{props.reveal.revealedServerSeed}</p>
              <p className="text-sm font-bold">
                {props.reveal.hashMatches === null
                  ? "Confira: SHA-256 dos bytes da semente revelada deve ser igual ao hash publicado."
                  : props.reveal.hashMatches
                    ? "SHA-256 da semente revelada confere com o hash publicado antes dos voos."
                    : "Atenção: o SHA-256 da semente revelada NÃO confere com o hash publicado."}
              </p>
            </div>
          ) : null}
        </div>

        <div className={styles.sheetSection}>
          <h3 className={styles.sheetHeading}>Seus últimos voos</h3>
          {props.history.length === 0 ? (
            <p className="text-sm text-[rgba(243,247,242,0.75)]">Nenhum voo nesta visita.</p>
          ) : (
            <ul className="space-y-1.5">
              {props.history.map((h) => (
                <li key={h.roundId} className="flex items-center justify-between gap-2 text-sm">
                  <span className={cn(styles.historyChip, h.cashoutX100 ? styles.historyWon : styles.historyLost)}>
                    {h.cashoutX100 ? `Retirou ${formatMultiplierX100(h.cashoutX100)}` : "Sem cash-out"}
                  </span>
                  <span className="text-xs text-[rgba(243,247,242,0.75)]">
                    queda {formatMultiplierX100(h.crashX100)} · {formatFcredMinor(h.payoutMinor - h.stakeMinor)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
