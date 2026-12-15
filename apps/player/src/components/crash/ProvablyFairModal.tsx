"use client";

import { CheckCircle2, ShieldCheck, Volume2, VolumeX, X } from "lucide-react";
import type { AviadorRoundView, AviadorSeedReveal, AviadorState } from "@/lib/aviador/contracts";

export interface ProvablyFairModalProps {
  open: boolean;
  onClose: () => void;
  seed: AviadorState["seed"] | null;
  round: AviadorRoundView | null;
  reveal: (AviadorSeedReveal & { hashMatches: boolean | null }) | null;
  revealing: boolean;
  inFlight: boolean;
  onRevealSeed: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export function ProvablyFairModal({
  open,
  onClose,
  seed,
  round,
  reveal,
  revealing,
  inFlight,
  onRevealSeed,
  soundEnabled,
  onToggleSound,
}: ProvablyFairModalProps) {
  if (!open) return null;

  const activeHash = round?.fairness.serverSeedHash ?? seed?.serverSeedHash ?? "—";
  const activeClientSeed = round?.fairness.clientSeed ?? seed?.clientSeed ?? "—";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes, regras e justiça comprovável"
      data-testid="aviador-settings"
    >
      <div className="flex max-h-[88dvh] w-full max-w-md flex-col gap-3.5 overflow-y-auto rounded-2xl border border-[#34383E] bg-[#1C1E21] p-4 text-[#F2EDE7] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#34383E] pb-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#E4B779]" aria-hidden="true" />
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#F2EDE7]">
              Justiça comprovável & Regras
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#34383E] bg-[#25282C] text-[#B8B8B8] hover:text-[#F2EDE7]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Som */}
        <div className="flex items-center justify-between rounded-xl border border-[#34383E] bg-[#121212] px-3 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#E4B779]" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#B8B8B8]" aria-hidden="true" />
            )}
            <span>Efeitos sonoros (WebAudio)</span>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            className="rounded-full border border-[#B88245]/60 bg-[#25282C] px-3 py-1 text-xs font-bold text-[#E4B779]"
          >
            {soundEnabled ? "Ativo" : "Mudo"}
          </button>
        </div>

        {/* Regras */}
        <div className="rounded-xl border border-[#34383E] bg-[#121212] p-3 text-xs leading-relaxed text-[#B8B8B8]">
          <p className="mb-1 font-bold text-[#F2EDE7]">Regras do Aviador Nobre</p>
          <p>
            Cada voo usa créditos fictícios <strong className="text-[#E4B779]">FCRED</strong> sem dinheiro real.
            O ponto de queda e o relógio do voo são autoritativos no Game Engine. Não há apostas automáticas em
            sequência: você controla cada decolagem e pode definir alvo de Auto Cashout por voo.
          </p>
        </div>

        {/* Compromisso Provably Fair */}
        <div className="flex flex-col gap-2 rounded-xl border border-[#B88245]/40 bg-[#121212] p-3 text-xs">
          <span className="font-bold text-[#E4B779]">Compromisso SHA-256 ativo</span>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-[#B8B8B8]">Server Seed Hash</span>
            <code
              className="break-all rounded-lg bg-[#1C1E21] p-2 font-mono text-[11px] text-[#F2EDE7]"
              data-testid="aviador-seed-hash"
            >
              {activeHash}
            </code>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#B8B8B8]">Client Seed</span>
              <p className="truncate font-mono text-[11px] text-[#F2EDE7]">{activeClientSeed}</p>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#B8B8B8]">Nonce</span>
              <p className="font-mono text-[11px] tabular-nums text-[#F2EDE7]">
                {round?.fairness.nonce ?? 0}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={revealing || inFlight}
            onClick={onRevealSeed}
            className="mt-1 rounded-xl border border-[#E4B779]/60 bg-[#B88245]/20 py-2 text-xs font-bold text-[#FDE68A] transition hover:bg-[#B88245]/30 disabled:opacity-45"
          >
            {revealing ? "Revelando semente…" : "Revelar e rotacionar semente do servidor"}
          </button>

          {reveal ? (
            <div className="mt-1 flex flex-col gap-1 rounded-lg border border-[#34383E] bg-[#1C1E21] p-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#4ADE80]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {reveal.hashMatches === true
                    ? "SHA-256 conferido localmente com sucesso"
                    : "Semente revelada"}
                </span>
              </div>
              <code className="break-all font-mono text-[10px] text-[#B8B8B8]">
                {reveal.revealedServerSeed}
              </code>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
