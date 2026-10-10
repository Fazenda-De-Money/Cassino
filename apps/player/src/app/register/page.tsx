"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { CheckboxField, Input, PasswordInput, Select } from "@/components/ui/FormFields";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import {
  evaluatePasswordRules,
  slugifyHandle,
  validateRegisterField,
  validateRegisterForm,
  type RegisterErrors,
  type RegisterFieldName,
  type RegisterFormValues,
} from "@/lib/validation/register-validation";
import { useUiStore } from "@/stores/ui-store";

type TouchedFields = Partial<Record<RegisterFieldName, boolean>>;

const ALL_TOUCHED: TouchedFields = {
  displayName: true,
  syntheticHandle: true,
  email: true,
  password: true,
  confirmPassword: true,
  declaredBirthYear: true,
  regionCode: true,
  termsAccepted: true,
};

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

  const [touched, setTouched] = useState<TouchedFields>({});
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

  const currentValues: RegisterFormValues = {
    displayName,
    syntheticHandle,
    email,
    password,
    confirmPassword,
    declaredBirthYear,
    regionCode,
    termsAccepted,
  };

  function syncFieldValidation(
    field: RegisterFieldName,
    nextValues: RegisterFormValues,
    forceShow = false,
  ) {
    const hasValue =
      field === "termsAccepted"
        ? nextValues.termsAccepted
        : String(nextValues[field]).length > 0;
    const shouldShow = forceShow || Boolean(touched[field]) || hasValue;
    const err = shouldShow ? validateRegisterField(field, nextValues) : undefined;
    setFieldErrors((prev) => {
      if (prev[field] === err) return prev;
      return { ...prev, [field]: err };
    });
  }

  function handleFieldBlur(field: RegisterFieldName) {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
    const err = validateRegisterField(field, currentValues);
    setFieldErrors((prev) => ({ ...prev, [field]: err }));
  }

  function getValidMessage(
    field: Exclude<RegisterFieldName, "termsAccepted">,
    label: string,
  ): string | undefined {
    const raw = String(currentValues[field]);
    const active = Boolean(touched[field]) || raw.length > 0;
    if (!active || fieldErrors[field]) return undefined;
    return validateRegisterField(field, currentValues) ? undefined : label;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (loading) return;

    setTouched(ALL_TOUCHED);
    const errors = validateRegisterForm(currentValues);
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
      if (err instanceof ApiClientError) {
        if (err.code === "WEAK_PASSWORD") {
          setFieldErrors((prev) => ({ ...prev, password: err.message }));
        } else if (err.code === "UNDERAGE_RESTRICTED") {
          setFieldErrors((prev) => ({ ...prev, declaredBirthYear: err.message }));
        } else if (err.code === "ACCOUNT_CONFLICT") {
          setFieldErrors((prev) => ({
            ...prev,
            email: err.message,
            syntheticHandle: err.message,
          }));
        } else if (err.code === "REGION_RESTRICTED") {
          setFieldErrors((prev) => ({ ...prev, regionCode: err.message }));
        }
        setServerError(err.message);
      } else {
        setServerError("Não foi possível registrar a conta sintética no PAM.");
      }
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

  const passwordCheck = evaluatePasswordRules(password);
  const strengthLabel =
    password.length === 0
      ? "Exige ao menos 6 caracteres com 1 letra maiúscula e 1 minúscula."
      : passwordCheck.allSatisfied
        ? "Todos os critérios de senha atendidos."
        : `${passwordCheck.satisfiedCount}/3 critérios atendidos`;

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
            validMessage={getValidMessage("displayName", "Nome de exibição válido.")}
            onBlur={() => handleFieldBlur("displayName")}
            onChange={(e) => {
              const nextName = e.target.value;
              const autoHandle = !handleTouched ? slugifyHandle(nextName) : syntheticHandle;
              setDisplayName(nextName);
              if (!handleTouched) {
                setSyntheticHandle(autoHandle);
              }
              const nextValues: RegisterFormValues = {
                ...currentValues,
                displayName: nextName,
                syntheticHandle: autoHandle,
              };
              syncFieldValidation("displayName", nextValues);
              if (!handleTouched && nextName.trim().length > 0) {
                syncFieldValidation("syntheticHandle", nextValues, true);
              }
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
            validMessage={getValidMessage("syntheticHandle", "Identificador disponível para uso.")}
            onBlur={() => {
              setHandleTouched(true);
              handleFieldBlur("syntheticHandle");
            }}
            onChange={(e) => {
              const nextHandle = e.target.value;
              setHandleTouched(true);
              setSyntheticHandle(nextHandle);
              syncFieldValidation("syntheticHandle", {
                ...currentValues,
                syntheticHandle: nextHandle,
              });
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
            validMessage={getValidMessage("email", "E-mail sintético válido.")}
            onBlur={() => handleFieldBlur("email")}
            onChange={(e) => {
              const nextEmail = e.target.value;
              setEmail(nextEmail);
              syncFieldValidation("email", {
                ...currentValues,
                email: nextEmail,
              });
            }}
            placeholder="participante@exemplo.test"
          />
          <div className="space-y-2">
            <PasswordInput
              label="Senha (mínimo 6 caracteres)"
              autoComplete="new-password"
              required
              hint={strengthLabel}
              value={password}
              error={fieldErrors.password}
              validMessage={getValidMessage("password", "Senha forte atendida.")}
              onBlur={() => handleFieldBlur("password")}
              onChange={(e) => {
                const nextPassword = e.target.value;
                setPassword(nextPassword);
                const nextValues: RegisterFormValues = {
                  ...currentValues,
                  password: nextPassword,
                };
                syncFieldValidation("password", nextValues);
                if (touched.confirmPassword || confirmPassword.length > 0) {
                  syncFieldValidation("confirmPassword", nextValues, true);
                }
              }}
            />
            <ul
              aria-label="Requisitos de segurança da senha"
              className="grid gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 text-xs"
            >
              {passwordCheck.rules.map((rule) => (
                <li
                  key={rule.id}
                  className={
                    rule.ok
                      ? "flex items-center gap-1.5 font-medium text-[var(--success)]"
                      : "flex items-center gap-1.5 text-[var(--muted-foreground)]"
                  }
                >
                  {rule.ok ? (
                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Circle aria-hidden="true" className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  )}
                  <span>{rule.label}</span>
                </li>
              ))}
            </ul>
          </div>
          <PasswordInput
            label="Confirmar senha"
            autoComplete="new-password"
            required
            value={confirmPassword}
            error={fieldErrors.confirmPassword}
            validMessage={getValidMessage("confirmPassword", "As senhas conferem.")}
            onBlur={() => handleFieldBlur("confirmPassword")}
            onChange={(e) => {
              const nextConfirm = e.target.value;
              setConfirmPassword(nextConfirm);
              syncFieldValidation("confirmPassword", {
                ...currentValues,
                confirmPassword: nextConfirm,
              });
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
              error={fieldErrors.declaredBirthYear}
              validMessage={
                touched.declaredBirthYear
                  ? getValidMessage("declaredBirthYear", "Maior de 18 anos confirmado.")
                  : undefined
              }
              onBlur={() => handleFieldBlur("declaredBirthYear")}
              onChange={(e) => {
                const nextYear = e.target.value;
                setTouched((prev) => ({ ...prev, declaredBirthYear: true }));
                setDeclaredBirthYear(nextYear);
                syncFieldValidation(
                  "declaredBirthYear",
                  { ...currentValues, declaredBirthYear: nextYear },
                  true,
                );
              }}
            />
            <Select
              label="Região sintética"
              value={regionCode}
              error={fieldErrors.regionCode}
              validMessage={
                touched.regionCode
                  ? getValidMessage("regionCode", "Região elegível confirmada.")
                  : undefined
              }
              onBlur={() => handleFieldBlur("regionCode")}
              onChange={(e) => {
                const nextRegion = e.target.value;
                setTouched((prev) => ({ ...prev, regionCode: true }));
                setRegionCode(nextRegion);
                syncFieldValidation(
                  "regionCode",
                  { ...currentValues, regionCode: nextRegion },
                  true,
                );
              }}
            >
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
              const nextAccepted = e.target.checked;
              setTouched((prev) => ({ ...prev, termsAccepted: true }));
              setTermsAccepted(nextAccepted);
              syncFieldValidation(
                "termsAccepted",
                { ...currentValues, termsAccepted: nextAccepted },
                true,
              );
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
