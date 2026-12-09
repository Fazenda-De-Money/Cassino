"use client";

import localFont from "next/font/local";
import { Suspense, useEffect, type ReactNode } from "react";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { FirstLoginBirthYearModal } from "@/components/account/FirstLoginBirthYearModal";
import { ShellA } from "@/design-lab/a/ShellA";
import { LabProvider } from "@/design-lab/state";
import { takeScroll } from "@/lib/navigation/game-return";
import { useSessionActor, useSignOut } from "./session";
import "@/design-lab/shared/lab-base.css";
import "@/design-lab/a/a.css";

// Mesma fonte licenciada da proposta aprovada (Ubuntu Sans variável, subset latino).
const ubuntu = localFont({
  src: [{ path: "../../../app/design-lab/fonts/UbuntuSans-Variable.woff2", weight: "100 800", style: "normal" }],
  variable: "--font-lab-ubuntu",
  display: "swap",
  preload: false,
});

/** Restaura a rolagem guardada quando o jogador volta de um jogo para a lista de origem. */
function ScrollRestore() {
  useEffect(() => {
    const path = `${window.location.pathname}${window.location.search}`;
    const y = takeScroll(path);
    if (y !== null) requestAnimationFrame(() => window.scrollTo(0, y));
  }, []);
  return null;
}

function BirthYearGate() {
  const actor = useSessionActor();
  const signOut = useSignOut();
  return (
    <FirstLoginBirthYearModal
      open={Boolean(actor && actor.role === "PLAYER" && actor.requiresBirthYear)}
      onLogout={signOut}
    />
  );
}

/**
 * Moldura canônica do Player: design aprovado (proposta A) servido nas rotas oficiais,
 * com sessão real. Única identidade visual do Player.
 */
export function CanonicalFrame({ children }: { children: ReactNode }) {
  return (
    <div className={ubuntu.variable}>
      <Suspense fallback={<div className="lab-root pa pa-canon" />}>
        <LabProvider proposal="a" canonical>
          <ShellA>
            <ErrorBoundary>{children}</ErrorBoundary>
          </ShellA>
        </LabProvider>
      </Suspense>
      <ScrollRestore />
      <BirthYearGate />
    </div>
  );
}
