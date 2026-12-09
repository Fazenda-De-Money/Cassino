"use client";

import type { ReactNode } from "react";
import { CanonicalFrame } from "@/components/layout/canonical/CanonicalFrame";

export interface PlayerShellComponentProps {
  title: string;
  subtitle?: string;
  hidePageHeader?: boolean;
  /** @deprecated shell antigo; ignorado pela moldura canônica. */
  showFooter?: boolean;
  /** @deprecated shell antigo; ignorado pela moldura canônica. */
  compactMainPadding?: boolean;
  children: ReactNode;
}

/** Fachada do Player: todas as páginas oficiais usam a moldura canônica do design aprovado. */
export function PlayerShell({ title, subtitle, hidePageHeader = false, children }: PlayerShellComponentProps) {
  return (
    <CanonicalFrame>
      {hidePageHeader ? null : (
        <header className="pa-page-head">
          <h1>{title}</h1>
          {subtitle ? <p>{subtitle}</p> : null}
        </header>
      )}
      {children}
    </CanonicalFrame>
  );
}
