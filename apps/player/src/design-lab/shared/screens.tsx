"use client";

// Conteúdo compartilhado (conta, notificações, suporte, acesso). O ENQUADRAMENTO
// (navegação, colunas, cabeçalhos) é de cada proposta — aqui só os blocos internos.
import { Bell, Eye, EyeOff, KeyRound, LoaderCircle, Lock, LogOut, Mail, Monitor, ShieldCheck, Smartphone, Ticket, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import {
  SUPPORT_TOPICS,
  SYNTHETIC_NOTIFICATIONS,
  SYNTHETIC_PROFILE,
  SYNTHETIC_SESSIONS,
  gameById,
} from "../data";
import { useLab } from "../state";
import { href } from "./nav";
import { useSignOut } from "@/components/layout/canonical/session";
import { EmptyState, Field, GameCard, Toggle } from "./ui";

export function AccountSectionBody({ section }: { section: string }) {
  const { notify, recents, base } = useLab();
  const save = (e: FormEvent) => {
    e.preventDefault();
    notify("Alterações salvas (protótipo — nada foi enviado)");
  };
  switch (section) {
    case "perfil":
      return (
        <form className="lab-form" onSubmit={save}>
          <div className="lab-avatar-row">
            <span className="lab-avatar lab-avatar-lg" aria-hidden>{SYNTHETIC_PROFILE.initials}</span>
            <button type="button" className="lab-btn lab-btn-quiet" onClick={() => notify("Envio de avatar indisponível no protótipo")}>Trocar avatar</button>
          </div>
          <Field label="Nome de exibição" defaultValue={SYNTHETIC_PROFILE.displayName} autoComplete="nickname" />
          <Field label="Nome de usuário" defaultValue={SYNTHETIC_PROFILE.handle} hint="Visível apenas para você neste ambiente." />
          <button className="lab-btn lab-btn-primary" type="submit">Salvar perfil</button>
        </form>
      );
    case "dados":
      return (
        <form className="lab-form" onSubmit={save}>
          <Field label="E-mail" type="email" defaultValue={SYNTHETIC_PROFILE.email} autoComplete="email" inputMode="email" />
          <Field label="Celular" type="tel" defaultValue="(00) 00000-0000" autoComplete="tel" hint="Número fictício de demonstração." />
          <button className="lab-btn lab-btn-primary" type="submit">Salvar dados</button>
        </form>
      );
    case "seguranca":
      return (
        <div className="lab-stack">
          <form className="lab-form" onSubmit={save}>
            <h3 className="lab-subhead"><KeyRound aria-hidden size={18} strokeWidth={1.75} /> Alterar senha</h3>
            <Field label="Senha atual" type="password" autoComplete="current-password" />
            <Field label="Nova senha" type="password" autoComplete="new-password" hint="Mínimo de 12 caracteres." />
            <Field label="Confirmar nova senha" type="password" autoComplete="new-password" />
            <button className="lab-btn lab-btn-primary" type="submit">Alterar senha</button>
          </form>
          <div>
            <h3 className="lab-subhead"><ShieldCheck aria-hidden size={18} strokeWidth={1.75} /> Verificação em duas etapas</h3>
            <Toggle label="Aplicativo autenticador" hint="Pede um código de 6 dígitos a cada novo acesso." defaultOn />
          </div>
          <div>
            <h3 className="lab-subhead"><Monitor aria-hidden size={18} strokeWidth={1.75} /> Sessões ativas</h3>
            <ul className="lab-list">
              {SYNTHETIC_SESSIONS.map((s) => (
                <li key={s.id} className="lab-row">
                  <div className="lab-row-text">
                    <span className="lab-row-label">{s.device === "Safari · iPhone" ? <Smartphone aria-hidden size={16} /> : null} {s.device}</span>
                    <p className="lab-row-hint">{s.place}</p>
                  </div>
                  {s.current ? (
                    <span className="lab-tag">Este dispositivo</span>
                  ) : (
                    <button type="button" className="lab-btn lab-btn-quiet" onClick={() => notify(`Sessão ${s.device} encerrada (protótipo)`)}>Encerrar</button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      );
    case "preferencias":
      return (
        <div className="lab-stack">
          <div className="lab-field">
            <label htmlFor="pref-lang">Idioma</label>
            <select id="pref-lang" defaultValue="pt-BR"><option value="pt-BR">Português (Brasil)</option><option value="en">English</option></select>
          </div>
          <Toggle label="Reduzir movimento" hint="Desativa transições e animações decorativas." />
          <Toggle label="Capas em alta resolução" hint="Usa mais dados em conexões móveis." defaultOn />
        </div>
      );
    case "notificacoes":
      return (
        <div className="lab-stack">
          <Toggle label="Novos títulos no catálogo" defaultOn />
          <Toggle label="Alertas de segurança" hint="Recomendado: novos acessos e alterações de senha." defaultOn />
          <Toggle label="Resumo semanal por e-mail" />
        </div>
      );
    case "privacidade":
      return (
        <div className="lab-stack">
          <Toggle label="Cookies de desempenho" hint="Ajudam a medir carregamento das páginas." />
          <Toggle label="Personalizar recomendações" hint="Usa seus favoritos para ordenar o catálogo." defaultOn />
          <div className="lab-actions">
            <button type="button" className="lab-btn lab-btn-quiet" onClick={() => notify("Exportação solicitada (protótipo)")}>Exportar meus dados</button>
            <button type="button" className="lab-btn lab-btn-danger" onClick={() => notify("Exclusão de conta indisponível no protótipo")}>Excluir conta</button>
          </div>
        </div>
      );
    case "historico": {
      const games = recents.map(gameById).filter((g) => !!g);
      return games.length ? (
        <div className="lab-mini-grid">
          {games.map((g) => <GameCard key={g.id} game={g} sizes="160px" meta={false} />)}
        </div>
      ) : (
        <EmptyState title="Nenhuma demonstração aberta ainda" text="As fichas que você abrir aparecem aqui." action={<Link className="lab-btn lab-btn-quiet" href={href(base, "catalogo")}>Ir ao catálogo</Link>} />
      );
    }
    case "uso-responsavel":
      return (
        <div className="lab-stack">
          <div className="lab-field">
            <label htmlFor="ur-break">Lembrete de pausa</label>
            <select id="ur-break" defaultValue="30"><option value="15">A cada 15 minutos</option><option value="30">A cada 30 minutos</option><option value="60">A cada 60 minutos</option></select>
          </div>
          <Toggle label="Mostrar tempo de sessão" hint="Exibe há quanto tempo você está conectado." defaultOn />
          <div className="lab-actions">
            <button type="button" className="lab-btn lab-btn-quiet" onClick={() => notify("Pausa de 24 h registrada (protótipo)")}>Fazer uma pausa de 24 h</button>
          </div>
        </div>
      );
    default:
      return null;
  }
}

export function SignOutButton({ className }: { className?: string }) {
  const { notify, canonical } = useLab();
  const signOut = useSignOut();
  return (
    <button type="button" className={className ?? "lab-btn lab-btn-quiet"} onClick={() => (canonical ? void signOut() : notify("Sessão de demonstração — nada a encerrar"))}>
      <LogOut aria-hidden size={18} strokeWidth={1.75} /> Sair
    </button>
  );
}

export function NotificationsList({ compact = false }: { compact?: boolean }) {
  const [items, setItems] = useState(() => SYNTHETIC_NOTIFICATIONS.map((n) => ({ ...n })));
  const unread = items.filter((n) => n.unread).length;
  return (
    <div className="lab-notifs">
      <div className="lab-notifs-head">
        <span>{unread ? `${unread} não lidas` : "Tudo lido"}</span>
        <button type="button" className="lab-link-btn" disabled={!unread} onClick={() => setItems((p) => p.map((n) => ({ ...n, unread: false })))}>
          Marcar todas como lidas
        </button>
      </div>
      {items.length ? (
        <ul className="lab-list">
          {items.slice(0, compact ? 3 : undefined).map((n) => (
            <li key={n.id} className={n.unread ? "lab-notif is-unread" : "lab-notif"}>
              <Bell aria-hidden size={18} strokeWidth={1.75} />
              <div>
                <p className="lab-notif-title">{n.title}</p>
                <p className="lab-notif-body">{n.body}</p>
                <p className="lab-notif-when">{n.when}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Sem notificações" text="Avisos de conta e segurança aparecem aqui." />
      )}
    </div>
  );
}

export function SupportTopics() {
  const { notify } = useLab();
  return (
    <div className="lab-stack">
      <div className="lab-faq">
        {SUPPORT_TOPICS.map((t) => (
          <details key={t.q}>
            <summary>{t.q}</summary>
            <p>{t.a}</p>
          </details>
        ))}
      </div>
      <form className="lab-form" onSubmit={(e) => { e.preventDefault(); notify("Mensagem registrada (protótipo — nada foi enviado)"); }}>
        <div className="lab-field">
          <label htmlFor="sup-msg">Fale com o suporte</label>
          <textarea id="sup-msg" rows={4} placeholder="Descreva o que aconteceu" />
        </div>
        <button className="lab-btn lab-btn-primary" type="submit">Enviar mensagem</button>
      </form>
    </div>
  );
}

export type AuthStep = "entrar" | "cadastro" | "recuperar" | "mfa" | "expirada" | "erro";
export const AUTH_STEPS: ReadonlyArray<{ key: AuthStep; label: string }> = [
  { key: "entrar", label: "Login" },
  { key: "cadastro", label: "Cadastro" },
  { key: "recuperar", label: "Recuperar senha" },
  { key: "mfa", label: "MFA" },
  { key: "expirada", label: "Sessão expirada" },
  { key: "erro", label: "Erro" },
];

const TITLES: Record<AuthStep, [string, string]> = {
  entrar: ["Entrar", "Acesse sua conta de homologação."],
  cadastro: ["Criar conta", "Cadastro restrito: use o código de convite que você recebeu."],
  recuperar: ["Recuperar senha", "Enviaremos um link para o e-mail cadastrado."],
  mfa: ["Verificação em duas etapas", "Digite o código de 6 dígitos do seu aplicativo autenticador."],
  expirada: ["Sua sessão expirou", "Por segurança, entre novamente para continuar de onde parou."],
  erro: ["Entrar", "Acesse sua conta de homologação."],
};

export function useAuthStep(): AuthStep {
  const raw = useSearchParams().get("etapa");
  return AUTH_STEPS.some((s) => s.key === raw) ? (raw as AuthStep) : "entrar";
}

/** Fluxo de acesso SIMULADO: nenhuma credencial é enviada; não altera a autenticação real. */
/** `rich`: versão detalhada (proposta A) — senha visível, força da senha, código em 6 casas, envio animado. */
export function AuthFlow({ rich = false }: { rich?: boolean }) {
  const step = useAuthStep();
  const { base, notify } = useLab();
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const go = (s: AuthStep) => router.replace(href(base, `acesso?etapa=${s}`), { scroll: false });
  const [title, lead] = TITLES[step];

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next: Record<string, string> = {};
    for (const [k, v] of data.entries()) if (!String(v).trim()) next[k] = "Campo obrigatório.";
    if (rich && step === "mfa" && String(data.get("codigo") ?? "").length < 6) next.codigo = "Digite os 6 dígitos.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const finish = () => {
      setBusy(false);
      if (step === "entrar" || step === "erro" || step === "expirada") go("mfa");
      else if (step === "mfa") notify("Protótipo: nenhuma autenticação real foi realizada");
      else notify(step === "cadastro" ? "Convite verificado (protótipo)" : "Link enviado (protótipo)");
    };
    if (!rich) return finish();
    setBusy(true);
    window.setTimeout(finish, 700); // só para demonstrar o estado de envio
  };

  const err = (k: string) => errors[k];
  return (
    <div className="lab-auth" data-rich={rich || undefined} key={rich ? step : undefined}>
      <h1 className="lab-auth-title">{title}</h1>
      <p className="lab-auth-lead">{lead}</p>
      {step === "erro" ? (
        <p className="lab-auth-alert" role="alert">E-mail ou senha incorretos. Confira os dados ou recupere sua senha.</p>
      ) : null}
      {step === "expirada" ? (
        <p className="lab-auth-note" role="status">Seus favoritos e preferências continuam salvos.</p>
      ) : null}
      <form className="lab-form" onSubmit={submit} noValidate key={step}>
        {step === "mfa" ? (
          rich ? <OtpInput error={err("codigo")} /> :
          <AuthInput name="codigo" label="Código de verificação" autoComplete="one-time-code" inputMode="numeric" error={err("codigo")} />
        ) : (
          <>
            {step === "cadastro" ? <AuthInput name="convite" label="Código de convite" error={err("convite")} icon={rich ? Ticket : undefined} placeholder={rich ? "Ex.: JADE-2026" : undefined} /> : null}
            {step === "cadastro" ? <AuthInput name="nome" label="Nome de exibição" autoComplete="nickname" error={err("nome")} icon={rich ? UserRound : undefined} placeholder={rich ? "Como quer ser chamado" : undefined} /> : null}
            <AuthInput name="email" label="E-mail" type="email" autoComplete="email" inputMode="email" error={err("email")} defaultValue={step === "expirada" ? SYNTHETIC_PROFILE.email : undefined} icon={rich ? Mail : undefined} placeholder={rich ? "voce@exemplo.com" : undefined} />
            {step !== "recuperar" ? (
              rich ? <PasswordInput strength={step === "cadastro"} error={err("senha")} onForgot={step === "cadastro" ? undefined : () => go("recuperar")} /> :
              <AuthInput name="senha" label="Senha" type="password" autoComplete={step === "cadastro" ? "new-password" : "current-password"} error={err("senha")} />
            ) : null}
            {rich && (step === "entrar" || step === "erro" || step === "expirada") ? (
              <label className="lab-check"><input type="checkbox" name="manter" value="1" defaultChecked /> <span>Lembrar de mim</span></label>
            ) : null}
          </>
        )}
        <button className={`lab-btn lab-btn-primary lab-btn-block${rich ? " pa-shine" : ""}`} type="submit" aria-busy={busy || undefined} disabled={busy}>
          {busy ? <LoaderCircle aria-hidden size={18} className="lab-spin" /> : null}
          {busy ? "Verificando…" : step === "mfa" ? "Verificar código" : step === "cadastro" ? "Criar conta" : step === "recuperar" ? "Enviar link" : "Entrar"}
        </button>
      </form>
      {rich ? (
        <p className="lab-auth-foot">
          {step === "cadastro" ? <>Já tem conta? <button type="button" className="lab-link-btn" onClick={() => go("entrar")}>Entrar</button></>
            : step === "entrar" || step === "erro" || step === "expirada" ? <>Recebeu um convite? <button type="button" className="lab-link-btn" onClick={() => go("cadastro")}>Criar conta</button></>
            : <button type="button" className="lab-link-btn" onClick={() => go("entrar")}>Voltar para o login</button>}
        </p>
      ) : <div className="lab-auth-links">
        {step === "entrar" || step === "erro" ? (
          <>
            <button type="button" className="lab-link-btn" onClick={() => go("recuperar")}>Esqueci minha senha</button>
            <button type="button" className="lab-link-btn" onClick={() => go("cadastro")}>Tenho um convite</button>
          </>
        ) : (
          <button type="button" className="lab-link-btn" onClick={() => go("entrar")}>Voltar para o login</button>
        )}
      </div>}
    </div>
  );
}

function PasswordInput({ strength, error, onForgot }: { strength: boolean; error?: string; onForgot?: () => void }) {
  const [show, setShow] = useState(false);
  const [value, setValue] = useState("");
  const score = [/.{8,}/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(value)).length;
  const labels = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"];
  return (
    <div className="lab-field">
      <div className="lab-field-row">
        <label htmlFor="auth-senha">Senha</label>
        {onForgot ? <button type="button" className="lab-link-btn lab-forgot" onClick={onForgot}>Esqueci minha senha</button> : null}
      </div>
      <div className="lab-pass lab-iconfield">
        <Lock aria-hidden size={18} className="lab-iconfield-ic" />
        <input id="auth-senha" placeholder={strength ? "Crie uma senha" : "Sua senha"} name="senha" type={show ? "text" : "password"} autoComplete={strength ? "new-password" : "current-password"} value={value} onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined} aria-describedby={[error ? "auth-senha-e" : "", strength ? "auth-senha-f" : ""].join(" ").trim() || undefined} />
        <button type="button" className="lab-pass-toggle" aria-label={show ? "Ocultar senha" : "Mostrar senha"} aria-pressed={show} onClick={() => setShow((v) => !v)}>
          {show ? <EyeOff aria-hidden size={18} /> : <Eye aria-hidden size={18} />}
        </button>
      </div>
      {strength ? (
        <div className="lab-strength" data-score={value ? score : undefined}>
          <span className="lab-strength-bar" aria-hidden><i /><i /><i /><i /></span>
          <small id="auth-senha-f">{value ? `Força: ${labels[score]}` : "Use 8+ caracteres, com maiúscula, número e símbolo."}</small>
        </div>
      ) : null}
      {error ? <p id="auth-senha-e" className="lab-field-error">{error}</p> : null}
    </div>
  );
}

function OtpInput({ error }: { error?: string }) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, v: string) => setDigits((d) => d.map((x, j) => (j === i ? v : x)));
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
  };
  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!v) return;
    e.preventDefault();
    setDigits(Array.from({ length: 6 }, (_, j) => v[j] ?? ""));
    refs.current[Math.min(v.length, 5)]?.focus();
  };
  return (
    <fieldset className="lab-field lab-otp-field">
      <legend>Código de verificação</legend>
      <input type="hidden" name="codigo" value={digits.join("")} />
      <div className="lab-otp" onPaste={onPaste}>
        {digits.map((d, i) => (
          <input key={i} ref={(el) => { refs.current[i] = el; }} value={d} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"} maxLength={1} autoFocus={i === 0}
            aria-label={`Dígito ${i + 1} de 6`} aria-invalid={error ? true : undefined} data-filled={d ? "" : undefined}
            onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(-1); set(i, v); if (v && i < 5) refs.current[i + 1]?.focus(); }}
            onKeyDown={(e) => onKey(i, e)} />
        ))}
      </div>
      <small className="lab-otp-hint">Use o app autenticador. Em homologação, qualquer código de 6 dígitos serve.</small>
      {error ? <p className="lab-field-error" role="alert">{error}</p> : null}
    </fieldset>
  );
}

function AuthInput(props: { name: string; label: string; type?: string; autoComplete?: string; inputMode?: "numeric" | "email"; error?: string; defaultValue?: string; icon?: LucideIcon; placeholder?: string }) {
  const id = `auth-${props.name}`;
  const Icon = props.icon;
  const input = (
    <input id={id} name={props.name} type={props.type ?? "text"} autoComplete={props.autoComplete} inputMode={props.inputMode} defaultValue={props.defaultValue} placeholder={props.placeholder}
      aria-invalid={props.error ? true : undefined} aria-describedby={props.error ? `${id}-e` : undefined} />
  );
  return (
    <div className="lab-field">
      <label htmlFor={id}>{props.label}</label>
      {Icon ? <div className="lab-iconfield"><Icon aria-hidden size={18} className="lab-iconfield-ic" />{input}</div> : input}
      {props.error ? <p id={`${id}-e`} className="lab-field-error">{props.error}</p> : null}
    </div>
  );
}

/** Ferramenta de homologação (não faz parte do design): troca o estado da tela de acesso. */
export function AuthStepSwitcher() {
  const step = useAuthStep();
  const { base } = useLab();
  return (
    <details className="lab-auth-tools">
      <summary>Estados da tela (homologação)</summary>
      <nav className="lab-auth-steps" aria-label="Estados de acesso (demonstração)">
        {AUTH_STEPS.map((s) => (
          <Link key={s.key} href={href(base, `acesso?etapa=${s.key}`)} replace scroll={false} aria-current={s.key === step ? "page" : undefined}>{s.label}</Link>
        ))}
      </nav>
    </details>
  );
}
