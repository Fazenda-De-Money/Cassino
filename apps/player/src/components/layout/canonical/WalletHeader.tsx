"use client";

import { ChevronDown, Eye, EyeOff, History, Plus, RotateCw, Wallet, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useSessionActor } from "./session";
import { useBalanceHidden, useWalletState, type WalletState } from "./wallet";
import "./wallet-header.css";

const MASK = "••••••";

function Amount({ state, hidden }: { state: WalletState; hidden: boolean }) {
  if (state.kind === "WALLET_LOADING") return <span className="wh-skel" aria-label="Carregando saldo" />;
  if (state.kind === "WALLET_ERROR") return <span className="wh-muted">Erro no saldo</span>;
  if (state.kind === "WALLET_UNAVAILABLE") return <span className="wh-muted">Indisponível</span>;
  if (hidden) return <span className="wh-num" aria-label="Saldo oculto">{MASK}</span>;
  const [num, unit] = state.label.split(" ");
  return (
    <span className="wh-num" key={state.label}>
      {num}<span className="wh-unit"> {unit}</span>
    </span>
  );
}

/**
 * Carteira compacta do header (saldo demonstrativo FCRED + atalho de depósito).
 * `preview` força um estado com fixture explícita (somente na rota de homologação da carteira).
 */
export function WalletHeader({ preview, previewHidden }: { preview?: WalletState; previewHidden?: boolean }) {
  const actor = useSessionActor(!preview);
  const real = useWalletState(!preview, actor?.id ?? null);
  const state = preview ?? real.state;
  const [hiddenPref, setHidden] = useBalanceHidden();
  const hidden = previewHidden ?? hiddenPref;
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const pathname = usePathname();
  const depositHref = pathname === "/wallet/deposit" ? pathname : `/wallet/deposit?from=${encodeURIComponent(pathname)}`;

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>("button, a")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } };
    const onDown = (e: MouseEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const canToggle = state.kind === "WALLET_AVAILABLE";

  return (
    <div className="wh" ref={rootRef} data-state={state.kind}>
      <div className="wh-group">
        <button
          ref={triggerRef}
          type="button"
          className="wh-balance"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          <Wallet aria-hidden size={18} strokeWidth={1.75} className="wh-ic" />
          {/* Nome acessível = prefixo + texto visível do saldo (WCAG 2.5.3 Label in Name). */}
          <span className="sr-only">Carteira demonstrativa, saldo </span>
          <Amount state={state} hidden={hidden} />
          <ChevronDown aria-hidden size={16} strokeWidth={1.75} className="wh-chev" />
        </button>
        <Link href={depositHref} className="wh-deposit" aria-label="Depositar">
          <Plus aria-hidden size={18} strokeWidth={2} />
          <span className="wh-deposit-t">Depositar</span>
        </Link>
      </div>

      {open ? (
        <div className="wh-menu-root">
          <button type="button" className="wh-scrim" aria-label="Fechar carteira" tabIndex={-1} onClick={() => close(false)} />
          <div ref={menuRef} id={menuId} className="wh-menu" role="dialog" aria-label="Carteira demonstrativa">
            <div className="wh-menu-head">
              <span className="wh-menu-kicker">Saldo demonstrativo · FCRED</span>
              <button type="button" className="wh-icon" aria-label="Fechar carteira" onClick={() => close()}>
                <X aria-hidden size={18} strokeWidth={1.75} />
              </button>
            </div>
            <p className="wh-menu-value" aria-live="polite"><Amount state={state} hidden={hidden} /></p>
            <p className="wh-menu-note">Créditos de homologação, sem dinheiro real.</p>
            <div className="wh-menu-actions">
              {canToggle ? (
                <button type="button" className="wh-row" onClick={() => setHidden(!hidden)} aria-pressed={hidden}>
                  {hidden ? <Eye aria-hidden size={18} strokeWidth={1.75} /> : <EyeOff aria-hidden size={18} strokeWidth={1.75} />}
                  {hidden ? "Mostrar saldo" : "Ocultar saldo"}
                </button>
              ) : null}
              {state.kind === "WALLET_ERROR" && !preview ? (
                <button type="button" className="wh-row" onClick={real.retry}>
                  <RotateCw aria-hidden size={18} strokeWidth={1.75} /> Tentar novamente
                </button>
              ) : null}
              <Link href="/account/history" className="wh-row" onClick={() => setOpen(false)}>
                <History aria-hidden size={18} strokeWidth={1.75} /> Histórico demonstrativo
              </Link>
              <Link href={depositHref} className="wh-row wh-row-primary" onClick={() => setOpen(false)}>
                <Plus aria-hidden size={18} strokeWidth={2} /> Depositar
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
