"use client";

import { ChevronDown, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SupportTicketsPanel } from "@/components/account/SupportTicketsPanel";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Card, CardHeader } from "@/components/ui/Card";

interface FaqItem {
  readonly id: string;
  readonly category: string;
  readonly question: string;
  readonly answer: string;
  readonly href?: string;
  readonly hrefLabel?: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: "faq-access",
    category: "Acesso à conta",
    question: "Como crio ou acesso minha conta na Esmeralda Bet?",
    answer:
      "Utilize a página de cadastro ou login com um e-mail válido de testes. Após entrar, o gerenciamento completo fica em Minha Conta.",
    href: "/login",
    hrefLabel: "Ir para login",
  },
  {
    id: "faq-auth-mfa",
    category: "Autenticação e MFA",
    question: "Esqueci minha senha ou preciso ativar verificação em duas etapas (MFA). Como proceder?",
    answer:
      "Na tela de recuperação você solicita um código para redefinir a senha. Com a sessão ativa, acesse Segurança da Conta para gerar e ativar o autenticador TOTP.",
    href: "/account/security",
    hrefLabel: "Abrir Segurança da Conta",
  },
  {
    id: "faq-sessions",
    category: "Segurança",
    question: "Como encerrar sessões em outros navegadores ou dispositivos?",
    answer:
      "Em Segurança da Conta você visualiza todas as sessões registradas e pode encerrar dispositivos específicos ou revogar todas as demais sessões imediatamente.",
    href: "/account/security",
    hrefLabel: "Gerenciar sessões",
  },
  {
    id: "faq-fcred",
    category: "Homologação FCRED",
    question: "Os créditos FCRED possuem valor monetário ou permitem depósitos e saques?",
    answer:
      "Não. A plataforma opera em ambiente fechado de homologação usando créditos virtuais FCRED sem dinheiro real, sem depósitos e sem saques.",
    href: "/wallet",
    hrefLabel: "Consultar saldo FCRED",
  },
  {
    id: "faq-responsible",
    category: "Privacidade e uso responsável",
    question: "Onde ajusto privacidade, limites de tempo ou pausas voluntárias?",
    answer:
      "As opções de consentimento ficam em Privacidade, e os tetos demonstrativos FCRED, pausas voluntárias e encerramento ficam em Uso Responsável.",
    href: "/account/responsible-use",
    hrefLabel: "Ir para Uso Responsável",
  },
];

export function SupportSection() {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);

  const visibleFaq = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.category.toLowerCase().includes(q) ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <div className="space-y-6">
      <AlertBanner
        kind="info"
        title="Ambiente de homologação Esmeralda Bet"
        detail="Dúvidas e chamados de suporte aplicam-se exclusivamente ao ambiente demonstrativo sem transações financeiras reais."
      />

      <SupportTicketsPanel />

      <Card>
        <CardHeader
          title="Perguntas Frequentes"
          subtitle="Encontre orientações rápidas sobre acesso, autenticação, segurança e uso responsável."
        />

        <label className="relative mb-4 flex h-11 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] pl-10 pr-4">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--muted-foreground)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar na Central de Ajuda..."
            aria-label="Buscar perguntas frequentes"
            className="h-full w-full bg-transparent text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none"
          />
        </label>

        {visibleFaq.length === 0 ? (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--muted-foreground)]">
            Nenhum tópico encontrado para &ldquo;{query}&rdquo;.
          </p>
        ) : (
          <div className="space-y-2.5">
            {visibleFaq.map((item) => {
              const isOpen = openId === item.id;
              const panelId = `support-panel-${item.id}`;
              return (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                  >
                    <div className="min-w-0">
                      <span className="block text-[11px] font-semibold text-[var(--primary)]">
                        {item.category}
                      </span>
                      <span className="block text-sm font-bold text-[var(--foreground)]">
                        {item.question}
                      </span>
                    </div>
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 text-[var(--muted-foreground)] transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  {isOpen ? (
                    <div id={panelId} className="border-t border-[var(--border)] px-4 py-3 text-sm text-[var(--muted-foreground)]">
                      <p className="leading-relaxed">{item.answer}</p>
                      {item.href && item.hrefLabel ? (
                        <Link
                          href={item.href}
                          className="mt-2 inline-flex min-h-10 items-center font-semibold text-[var(--primary)] hover:underline"
                        >
                          {item.hrefLabel}
                        </Link>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Atalhos de Autoatendimento"
          subtitle="Acesse diretamente as ferramentas disponíveis na Central da Conta."
        />
        <div className="flex flex-wrap gap-3">
          <Link
            href="/recover"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            Recuperar acesso
          </Link>
          <Link
            href="/account/security"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            Segurança e MFA
          </Link>
          <Link
            href="/account/privacy"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            Privacidade e dados
          </Link>
        </div>
        <p className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--muted-foreground)]">
          Precisa falar com o time operacional?{" "}
          <Link href="/account/support/new" className="inline-flex min-h-11 items-center font-semibold text-[var(--primary)] hover:underline">
            Abrir novo chamado de suporte
          </Link>
        </p>
      </Card>
    </div>
  );
}
