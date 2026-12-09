"use client";

import { Suspense, type ComponentType, type ReactNode } from "react";
import { ScreenA } from "./a/ScreensA";
import { ShellA } from "./a/ShellA";
import { ScreenB } from "./b/ScreensB";
import { ShellB } from "./b/ShellB";
import { ScreenC } from "./c/ScreensC";
import { ShellC } from "./c/ShellC";
import type { LabProposal } from "./data";
import { LabProvider } from "./state";

const SHELLS: Record<LabProposal, ComponentType<{ children: ReactNode }>> = { a: ShellA, b: ShellB, c: ShellC };
const SCREENS: Record<LabProposal, ComponentType<{ screen: string }>> = { a: ScreenA, b: ScreenB, c: ScreenC };

export function ProposalFrame({ proposal, children }: { proposal: LabProposal; children: ReactNode }) {
  const Shell = SHELLS[proposal];
  return (
    <Suspense fallback={<div className="lab-root" />}>
      <LabProvider proposal={proposal}>
        <Shell>{children}</Shell>
      </LabProvider>
    </Suspense>
  );
}

export function ProposalScreen({ proposal, screen }: { proposal: LabProposal; screen: string }) {
  const Screen = SCREENS[proposal];
  return <Screen screen={screen} />;
}
