"use client";

import { Ban, Check, Info, X, Zap } from "lucide-react";
import Link from "next/link";
import { useId, useState, useSyncExternalStore } from "react";
import { resolveGameReturn } from "@/lib/navigation/game-return";
import "./deposit-panel.css";

const QUICK = [20, 50, 100, 200];
const MIN = 10;
const MAX = 5000;
const noop = () => () => {};

function brl(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * Interface de depósito — SOMENTE estrutura visual de homologação.
 * PAYMENT_PROCESSING = DISABLED: sem gateway, sem QR Code, sem código PIX, sem dados bancários e
 * sem chamada a qualquer endpoint. O botão final permanece desabilitado.
 */
export function DepositPanel() {
  const closeHref = useSyncExternalStore(
    noop,
    () => resolveGameReturn(new URLSearchParams(window.location.search).get("from"), "/"),
    () => "/",
  );
  const fieldId = useId();
  const hintId = useId();
  const [raw, setRaw] = useState("");
  const value = Number(raw.replace(/\./g, "").replace(",", "."));
  const touched = raw.trim() !== "";
  const valid = touched && Number.isFinite(value) && value >= MIN && value <= MAX;
  const error = touched && !valid ? `Informe um valor entre ${brl(MIN)} e ${brl(MAX)}.` : null;

  return (
    <section className="dp" aria-labelledby="dp-title">
      <header className="dp-head">
        <div>
          <h1 id="dp-title">Depositar</h1>
          <span className="dp-badge">Homologação · demonstrativo</span>
        </div>
        <Link href={closeHref} className="dp-close" aria-label="Fechar depósito">
          <X aria-hidden size={20} strokeWidth={1.75} />
        </Link>
      </header>

      <p className="dp-alert" role="note">
        <Ban aria-hidden size={18} strokeWidth={1.75} />
        <span>Pagamentos reais estão desativados neste ambiente. Nada será cobrado e nenhum saldo será creditado.</span>
      </p>

      <div className="dp-field" data-state={error ? "erro" : valid ? "ok" : "vazio"}>
        <label htmlFor={fieldId}>Valor demonstrativo</label>
        <div className="dp-input">
          <span aria-hidden>R$</span>
          <input
            id={fieldId}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={raw}
            onChange={(e) => setRaw(e.target.value.replace(/[^\d.,]/g, "").slice(0, 9))}
            aria-invalid={!!error}
            aria-describedby={hintId}
          />
          {valid ? <Check aria-hidden size={18} strokeWidth={2} className="dp-ok" /> : null}
        </div>
        <p id={hintId} className="dp-hint" aria-live="polite">{error ?? `Mínimo ${brl(MIN)} · máximo ${brl(MAX)}`}</p>
        <div className="dp-quick" role="group" aria-label="Valores rápidos">
          {QUICK.map((q) => (
            <button key={q} type="button" aria-pressed={valid && value === q} onClick={() => setRaw(String(q))}>
              {brl(q)}
            </button>
          ))}
        </div>
      </div>

      <fieldset className="dp-method">
        <legend>Método</legend>
        <div className="dp-pix" aria-current="true">
          <span className="dp-pix-mark" aria-hidden>PIX</span>
          <span className="dp-pix-t"><strong>PIX</strong><small>Representação visual · sem QR Code ou chave</small></span>
          <Zap aria-hidden size={18} strokeWidth={1.75} />
        </div>
      </fieldset>

      <dl className="dp-summary">
        <div><dt>Valor informado</dt><dd>{valid ? brl(value) : "—"}</dd></div>
        <div><dt>Método</dt><dd>PIX (demonstrativo)</dd></div>
        <div><dt>Status</dt><dd className="dp-off">Indisponível em homologação</dd></div>
      </dl>

      <button type="button" className="dp-submit" disabled aria-describedby="dp-off-note">
        Pagamentos indisponíveis
      </button>
      <p id="dp-off-note" className="dp-foot">
        <Info aria-hidden size={14} strokeWidth={1.75} /> Os créditos FCRED de homologação não têm valor monetário.
      </p>
    </section>
  );
}
