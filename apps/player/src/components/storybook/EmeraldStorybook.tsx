"use client";

import { useState } from "react";
import { StorybookFeedbackSections } from "@/components/storybook/StorybookFeedbackSections";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { CheckboxField, Input, PasswordInput, Select } from "@/components/ui/FormFields";

const LOGIN_STATES_CATALOG = [
  { key: "DEFAULT", desc: "Campos limpos e foco inicial disponível." },
  { key: "FOCUS", desc: "Anel visível :focus-visible Esmeralda." },
  { key: "SUBMITTING", desc: "Botão com spinner e bloqueio de duplo envio." },
  { key: "INVALID_INPUT", desc: "Validação inline por campo com role=alert." },
  { key: "INVALID_CREDENTIALS", desc: "Mensagem genérica anti-enumeração (401/403)." },
  { key: "RATE_LIMITED", desc: "Aviso de espera após HTTP 429." },
  { key: "NETWORK_ERROR", desc: "Estado recuperável sem simular login falso." },
  { key: "SESSION_EXPIRED", desc: "Aviso claro ao retornar por expiração." },
  { key: "SUCCESS", desc: "Confirmação breve e redirecionamento seguro." },
] as const;

const STORYBOOK_LINKS = [
  { id: "sb-buttons", label: "Botões" },
  { id: "sb-inputs", label: "Inputs" },
  { id: "sb-selects", label: "Selects" },
  { id: "sb-cards", label: "Cards" },
  { id: "sb-modals", label: "Modais" },
  { id: "sb-skeletons", label: "Skeletons" },
  { id: "sb-toasts", label: "Toasts" },
  { id: "sb-empty-error", label: "Empty" },
  { id: "sb-errors", label: "Errors" },
  { id: "sb-tabs-tooltips", label: "Tabs & Tooltips" },
] as const;

/** Storybook local interativo dos 11 componentes Esmeralda e estados obrigatórios. */
export function EmeraldStorybook() {
  const [sampleText, setSampleText] = useState("participante@exemplo.test");
  const [samplePass, setSamplePass] = useState("LabEsmeralda#2026");
  const [sampleCheck, setSampleCheck] = useState(true);
  const [sampleSelect, setSampleSelect] = useState("roulette_eu");
  const [pressedDemo, setPressedDemo] = useState(false);

  return (
    <div className="space-y-8">
      <nav
        aria-label="Índice de componentes do Storybook"
        className="flex flex-wrap gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 shadow-[var(--elev-1)]"
      >
        {STORYBOOK_LINKS.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="inline-flex min-h-11 items-center rounded-md bg-[var(--surface)] px-3 text-xs font-bold uppercase tracking-[0.03em] text-[var(--foreground)] transition-colors duration-150 hover:border-[var(--primary)] hover:bg-[var(--popover)]"
          >
            {item.label}
          </a>
        ))}
      </nav>

      <section id="sb-buttons" aria-labelledby="sb-buttons-title" className="space-y-4">
        <h2 id="sb-buttons-title" className="text-xl font-bold text-[var(--foreground)]">
          1. Botões
        </h2>
        <Card>
          <CardHeader title="Variantes e Estados" subtitle="Alvos >= 44 px em todos os níveis de ênfase." />
          <div className="flex flex-wrap gap-3">
            <Button variant="primary">Default (Primário)</Button>
            <Button variant="primary" className="bg-[var(--primary-hover)]">Hover (Preview)</Button>
            <Button variant="primary" className="outline-2 outline-offset-2 outline-[var(--ring)]">Focus (Preview)</Button>
            <Button
              variant="secondary"
              aria-pressed={pressedDemo}
              onClick={() => setPressedDemo((p) => !p)}
              className={pressedDemo ? "scale-[0.98] border-[var(--primary)] bg-[var(--card)]" : ""}
            >
              {pressedDemo ? "Pressed (Ativo)" : "Pressed (Alternar)"}
            </Button>
            <Button variant="primary" disabled>Disabled</Button>
            <Button variant="primary" loading>Loading</Button>
            <Button variant="destructive">Error / Restritivo</Button>
            <Button variant="ghost">Ghost</Button>
          </div>
        </Card>
      </section>

      <section id="sb-inputs" aria-labelledby="sb-inputs-title" className="space-y-4">
        <h2 id="sb-inputs-title" className="text-xl font-bold text-[var(--foreground)]">
          2. Inputs e Campos de Senha
        </h2>
        <Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Input padrão (default / hover / focus)"
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              hint="Fonte mínima 16 px para evitar zoom forçado no mobile."
            />
            <PasswordInput
              label="PasswordInput com alternância"
              value={samplePass}
              onChange={(e) => setSamplePass(e.target.value)}
              hint="Botão embutido >= 44x44 px."
            />
            <Input label="Input desabilitado (disabled)" value="somente_leitura_pam" disabled />
            <Input
              label="Input com erro inline (error)"
              defaultValue="valor_invalido"
              error="Formato inválido para o campo informado."
              readOnly
            />
            <div className="md:col-span-2 grid gap-4 md:grid-cols-2">
              <CheckboxField
                label="Checkbox padrão (termos do laboratório)"
                checked={sampleCheck}
                onChange={(e) => setSampleCheck(e.target.checked)}
              />
              <CheckboxField
                label="Checkbox com erro obrigatório"
                checked={false}
                onChange={() => {}}
                error="Aceite obrigatório para prosseguir."
              />
            </div>
          </div>
        </Card>
      </section>

      <section id="sb-selects" aria-labelledby="sb-selects-title" className="space-y-4">
        <h2 id="sb-selects-title" className="text-xl font-bold text-[var(--foreground)]">
          3. Selects
        </h2>
        <Card>
          <div className="grid gap-4 md:grid-cols-3">
            <Select label="Select padrão" value={sampleSelect} onChange={(e) => setSampleSelect(e.target.value)}>
              <option value="roulette_eu">Roleta Europeia</option>
              <option value="slots_3x1">Cilindros 3×1</option>
              <option value="dice">Dado D6</option>
              <option value="coinflip">Cara ou Coroa</option>
            </Select>
            <Select label="Select desabilitado" disabled defaultValue="dice">
              <option value="dice">Dado D6 (congelado)</option>
            </Select>
            <Select label="Select com erro" defaultValue="" error="Selecione uma família válida.">
              <option value="">Selecionar...</option>
            </Select>
          </div>
        </Card>
      </section>

      <StorybookFeedbackSections />

      <section aria-labelledby="sb-harness-title" className="space-y-4">
        <h2 id="sb-harness-title" className="text-xl font-bold text-[var(--foreground)]">
          Harness Visual Isolado — Identidade e Avatar (Não Operacional)
        </h2>
        <Card>
          <CardHeader
            title="Catálogo dos 9 Estados de Login & Avatares Locais"
            subtitle="Referência isolada de interface; rotas protegidas exigem sessão real validada pelo PAM."
            action={<Badge tone="warning">HARNESS VISUAL ISOLADO</Badge>}
          />
          <div className="mb-5 flex flex-wrap items-center gap-4">
            <Avatar name="Maria Silva" size="sm" variant="initials" />
            <Avatar name="Maria Silva" size="md" variant="emerald" />
            <Avatar name="Maria Silva" size="lg" variant="gold" />
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {LOGIN_STATES_CATALOG.map((item) => (
              <div key={item.key} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
                <p className="font-mono font-bold text-[var(--primary)]">{item.key}</p>
                <p className="mt-1 text-[var(--muted-foreground)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>
    </div>
  );
}
