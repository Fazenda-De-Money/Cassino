"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { CheckboxField, Input, PasswordInput, Select } from "@/components/ui/FormFields";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

interface RegisterErrors {
  displayName?: string;
  syntheticHandle?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  termsAccepted?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE_RE = /^[a-zA-Z0-9_.-]{3,32}$/;

function slugifyHandle(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
}

export default function RegisterPage() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [displayName, setDisplayName] = useState("");
  const [syntheticHandle, setSyntheticHandle] = useState("");
  const [handleTouched, setHandleTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [declaredBirthYear, setDeclaredBirthYear] = useState("1995");
  const [regionCode, setRegionCode] = useState("BR-LAB");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<RegisterErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmedEmail, setConfirmedEmail] = useState<string | null>(null);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const t = setTimeout(() => setResendCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldownSec]);

  function validateForm(): RegisterErrors {
    const errors: RegisterErrors = {};
    if (displayName.trim().length < 2) errors.displayName = "Informe ao menos 2 caracteres.";
    if (!HANDLE_RE.test(syntheticHandle.trim())) {
      errors.syntheticHandle = "Use de 3 a 32 caracteres (letras, números, ponto, hífen ou _).";
    }
    if (!EMAIL_RE.test(email.trim())) errors.email = "Informe um e-mail sintético válido.";
    if (password.length < 10) errors.password = "A senha deve ter ao menos 10 caracteres.";
    if (confirmPassword !== password) errors.confirmPassword = "As senhas informadas não conferem.";
    if (!termsAccepted) errors.termsAccepted = "Aceite os termos do laboratório para continuar.";
    return errors;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;

    const errors = validateForm();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setServerError("Corrija os campos assinalados antes de criar a conta de teste.");
      return;
    }

    setLoading(true);
    setServerError(null);
    try {
      await playerFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          syntheticHandle: syntheticHandle.trim(),
          displayName: displayName.trim(),
          declaredBirthYear: Number.parseInt(declaredBirthYear, 10),
          regionCode,
          password,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "Conta sintética criada no PAM" });
      setConfirmedEmail(email.trim());
      setResendCooldownSec(60);
    } catch (err) {
      setServerError(
        err instanceof ApiClientError
          ? err.message
          : "Não foi possível registrar a conta sintética no PAM.",
      );
    } finally {
      setLoading(false);
    }
  }

  function handleLocalResend() {
    if (resendCooldownSec > 0) return;
    setResendCooldownSec(60);
    setResendNotice(
      "Solicitação neutra registrada na caixa local de teste. Nenhuma credencial sensível foi retransmitida.",
    );
  }

  const strengthLabel =
    password.length === 0
      ? undefined
      : password.length >= 14
        ? "Comprimento adequado (passphrase recomendada)"
        : password.length >= 10
          ? "Mínimo atingido (10+ caracteres)"
          : `Faltam ${10 - password.length} caracteres`;

  return (
    <AuthLayout
      title={confirmedEmail ? "Conta de teste provisionada" : "Criar conta sintética"}
      subtitle={
        confirmedEmail
          ? "Provisionamento local concluído no PAM com papel padrão player."
          : "Use identificadores fictícios. Não informe documentos pessoais nem dados financeiros reais."
      }
      badgeText="Cadastro Laboratorial · Papel Player"
      footerLinks={
        <p>
          Já possui conta no PAM?{" "}
          <Link href="/login" className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline">
            Voltar ao login
          </Link>
        </p>
      }
    >
      {confirmedEmail ? (
        <div data-register-state="CONFIRMED" className="space-y-4">
          <AlertBanner
            kind="success"
            title="Confirmação local registrada"
            detail={`Conta ${confirmedEmail} criada com papel player atribuído pelo servidor.`}
          />
          <ol className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 text-sm text-[var(--foreground)]">
            <li className="flex items-center gap-2"><CheckCircle2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" /> 1. Validação dos campos sintéticos</li>
            <li className="flex items-center gap-2"><CheckCircle2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" /> 2. Registro seguro com hash server-side</li>
            <li className="flex items-center gap-2"><CheckCircle2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" /> 3. Papel restrito a participante (player)</li>
            <li className="flex items-center gap-2"><CheckCircle2 aria-hidden="true" className="h-4 w-4 text-[var(--primary)]" /> 4. Sessão própria pronta para uso</li>
          </ol>
          {resendNotice ? <AlertBanner kind="info" title="Caixa local de teste" detail={resendNotice} /> : null}
          <div className="flex flex-col gap-2">
            <Link
              href="/profile"
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
            >
              Acessar Minha Conta
            </Link>
            <Button
              variant="secondary"
              disabled={resendCooldownSec > 0}
              onClick={handleLocalResend}
            >
              {resendCooldownSec > 0
                ? `Reenvio disponível em ${resendCooldownSec}s`
                : "Reenviar confirmação local"}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {serverError ? <AlertBanner kind="error" title="Revisar cadastro" detail={serverError} /> : null}

          <Input
            label="Nome de exibição"
            autoComplete="name"
            required
            maxLength={80}
            value={displayName}
            error={fieldErrors.displayName}
            onChange={(e) => {
              const nextName = e.target.value;
              setDisplayName(nextName);
              if (!handleTouched) {
                setSyntheticHandle(slugifyHandle(nextName));
              }
              setFieldErrors((p) => ({
                ...p,
                displayName: undefined,
                syntheticHandle: !handleTouched ? undefined : p.syntheticHandle,
              }));
            }}
            placeholder="Participante Experimental 01"
          />
          <Input
            label="Identificador sintético (handle)"
            autoComplete="username"
            required
            maxLength={32}
            hint="Letras, números, ponto, hífen ou underscore."
            value={syntheticHandle}
            error={fieldErrors.syntheticHandle}
            onChange={(e) => {
              setHandleTouched(true);
              setSyntheticHandle(e.target.value);
              if (fieldErrors.syntheticHandle) setFieldErrors((p) => ({ ...p, syntheticHandle: undefined }));
            }}
            placeholder="lab_player_01"
          />
          <Input
            label="E-mail sintético"
            type="email"
            autoComplete="email"
            required
            value={email}
            error={fieldErrors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
            }}
            placeholder="participante@exemplo.test"
          />
          <PasswordInput
            label="Senha (mínimo 10 caracteres)"
            autoComplete="new-password"
            required
            hint={strengthLabel ?? "Aceita frases secretas e gerenciadores de senha."}
            value={password}
            error={fieldErrors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
            }}
          />
          <PasswordInput
            label="Confirmar senha"
            autoComplete="new-password"
            required
            value={confirmPassword}
            error={fieldErrors.confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Ano declarado"
              type="number"
              inputMode="numeric"
              min={1920}
              max={2025}
              required
              value={declaredBirthYear}
              onChange={(e) => setDeclaredBirthYear(e.target.value)}
            />
            <Select label="Região sintética" value={regionCode} onChange={(e) => setRegionCode(e.target.value)}>
              <option value="BR-LAB">BR-LAB (Elegível)</option>
              <option value="EU-LAB">EU-LAB (Elegível)</option>
              <option value="RESTRICTED-01">RESTRICTED-01 (Restrita)</option>
            </Select>
          </div>
          <CheckboxField
            label="Aceito os termos do ambiente experimental local (créditos fictícios FCRED, sem valor real)."
            checked={termsAccepted}
            error={fieldErrors.termsAccepted}
            onChange={(e) => {
              setTermsAccepted(e.target.checked);
              if (fieldErrors.termsAccepted) setFieldErrors((p) => ({ ...p, termsAccepted: undefined }));
            }}
          />
          <Button type="submit" loading={loading} className="min-h-12 w-full">
            Criar conta sintética
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
