"use client";

import {
  ChevronDown,
  Clock,
  HeartHandshake,
  HelpCircle,
  Lock,
  LogOut,
  Shield,
  Sliders,
  UserCircle,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ShellSessionActor } from "@/components/layout/shell-contracts";
import { Avatar } from "@/components/ui/Avatar";
import { Dropdown } from "@/components/ui/Dropdown";
import { useUiStore } from "@/stores/ui-store";

const ACCOUNT_SECTIONS = [
  {
    id: "main",
    items: [
      { href: "/account/profile", label: "Meu perfil", Icon: UserCircle },
      { href: "/account/profile#dados-pessoais", label: "Dados pessoais", Icon: UserCircle },
      { href: "/account/security", label: "Segurança", Icon: Shield },
      { href: "/account/history", label: "Histórico", Icon: Clock },
    ],
  },
  {
    id: "controls",
    items: [
      { href: "/account/preferences", label: "Preferências", Icon: Sliders },
      { href: "/account/privacy", label: "Privacidade", Icon: Lock },
      { href: "/account/responsible-use", label: "Uso responsável", Icon: HeartHandshake },
    ],
  },
  {
    id: "help",
    items: [{ href: "/account/support", label: "Central de ajuda", Icon: HelpCircle }],
  },
] as const;

export function AccountMenu({
  actor,
  onLogout,
}: {
  actor: ShellSessionActor;
  onLogout: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const avatarStyle = useUiStore((s) => s.avatarStyle);

  return (
    <Dropdown
      open={open}
      onClose={() => setOpen(false)}
      label="Menu da conta"
      panelClassName="w-64 p-2"
      trigger={
        <button
          type="button"
          data-testid="account-menu-trigger"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--popover)] pl-1.5 pr-3 text-sm font-semibold text-[var(--foreground)] transition-colors duration-[var(--motion-instant,120ms)] hover:border-[var(--primary)]"
        >
          <Avatar name={actor.displayName} size="sm" variant={avatarStyle} />
          <span className="max-w-[120px] truncate">{actor.displayName}</span>
          <ChevronDown
            aria-hidden="true"
            className={`h-3.5 w-3.5 text-[var(--muted-foreground)] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          />
        </button>
      }
    >
      <div className="border-b border-[var(--border)] px-3 py-2">
        <p className="truncate text-sm font-bold text-[var(--foreground)]">{actor.displayName}</p>
        <p className="truncate text-xs text-[var(--muted-foreground)]">{actor.email}</p>
      </div>

      <div className="py-1">
        {ACCOUNT_SECTIONS.map((section, idx) => (
          <div
            key={section.id}
            className={idx > 0 ? "mt-1 border-t border-[var(--border)] pt-1" : undefined}
          >
            {section.items.map(({ href, label, Icon }) => (
              <Link
                key={label}
                href={href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-[var(--foreground)] transition-colors duration-150 hover:bg-[var(--surface)] hover:text-[var(--primary)]"
              >
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        ))}
      </div>

      <div className="border-t border-[var(--border)] pt-1">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            void onLogout();
          }}
          className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-semibold text-[var(--destructive-text)] transition-colors duration-150 hover:bg-[var(--surface)]"
        >
          <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>Sair</span>
        </button>
      </div>
    </Dropdown>
  );
}
