"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { CheckboxField, Input, PasswordInput, Select } from "@/components/ui/FormFields";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import {
  evaluatePasswordRules,
  validateRegisterField,
  validateRegisterForm,
  type RegisterErrors,
  type RegisterFieldName,
  type RegisterFormValues,
} from "@/lib/validation/register-validation";
import type { SceneSignal } from "./types";

interface PlayerRegisterFormProps {
  busy: boolean;
  setBusy: (v: boolean) => void;
  setBannerError: (msg: string | null) => void;
  emitSignal: (s: SceneSignal) => void;
  onRegistered: (email: string) => void;
}

export function PlayerRegisterForm({
  busy,
  setBusy,
  setBannerError,
  emitSignal,
  onRegistered,
}: PlayerRegisterFormProps) {
  const queryClient = useQueryClient();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [birthYear, setBirthYear] = useState("1995");
  const [regionCode, setRegionCode] = useState("BR-LAB");
  const [terms, setTerms] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<RegisterFieldName, boolean>>>({});
  const [regErrors, setRegErrors] = useState<RegisterErrors>({});

  const regValues: RegisterFormValues = {
    firstName,
    lastName,
    email: regEmail,
    password: regPassword,
    confirmPassword: regConfirm,
    declaredBirthYear: birthYear,
    regionCode,
    termsAccepted: terms,
  };

  function syncRegField(field: RegisterFieldName, next: RegisterFormValues, forceShow = false) {
    const hasVal = field === "termsAccepted" ? next.termsAccepted : String(next[field]).length > 0;
    const show = forceShow || Boolean(touched[field]) || hasVal;
    const err = show ? validateRegisterField(field, next) : undefined;
    setRegErrors((prev) => (prev[field] === err ? prev : { ...prev, [field]: err }));
  }

  function validMsg(field: Exclude<RegisterFieldName, "termsAccepted">, label: string): string | undefined {
    const active = Boolean(touched[field]) || String(regValues[field]).length > 0;
    if (!active || regErrors[field]) return undefined;
    return validateRegisterField(field, regValues) ? undefined : label;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTouched({
      firstName: true,
      lastName: true,
      email: true,
      password: true,
      confirmPassword: true,
      declaredBirthYear: true,
      regionCode: true,
      termsAccepted: true,
    });
    const errs = validateRegisterForm(regValues);
    setRegErrors(errs);
    if (Object.keys(errs).length > 0) {
      emitSignal("error");
      setBannerError("Corrija os campos assinalados antes de criar a conta.");
      return;
    }

    setBusy(true);
    setBannerError(null);
    emitSignal("loading");
    try {
      const fn = firstName.trim();
      const ln = lastName.trim();
      await playerFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          firstName: fn,
          lastName: ln,
          displayName: `${fn} ${ln}`,
          email: regEmail.trim(),
          declaredBirthYear: Number.parseInt(birthYear, 10),
          regionCode,
          password: regPassword,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      emitSignal("confirmed");
      onRegistered(regEmail.trim());
    } catch (err) {
      emitSignal("error");
      setBannerError(err instanceof ApiClientError ? err.message : "Falha ao registrar conta no PAM.");
    } finally {
      setBusy(false);
    }
  }

  const passwordCheck = evaluatePasswordRules(regPassword);

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Nome"
          autoComplete="given-name"
          required
          value={firstName}
          error={regErrors.firstName}
          validMessage={validMsg("firstName", "Nome válido.")}
          onFocus={() => emitSignal("focus-identity")}
          onBlur={() => setTouched((p) => ({ ...p, firstName: true }))}
          onChange={(e) => {
            const v = e.target.value;
            setFirstName(v);
            syncRegField("firstName", { ...regValues, firstName: v });
          }}
          placeholder="Lucas"
        />
        <Input
          label="Sobrenome"
          autoComplete="family-name"
          required
          value={lastName}
          error={regErrors.lastName}
          validMessage={validMsg("lastName", "Sobrenome válido.")}
          onFocus={() => emitSignal("focus-identity")}
          onBlur={() => setTouched((p) => ({ ...p, lastName: true }))}
          onChange={(e) => {
            const v = e.target.value;
            setLastName(v);
            syncRegField("lastName", { ...regValues, lastName: v });
          }}
          placeholder="Almeida"
        />
      </div>
      <Input
        label="E-mail"
        type="email"
        autoComplete="email"
        required
        value={regEmail}
        error={regErrors.email}
        validMessage={validMsg("email", "E-mail válido.")}
        onFocus={() => emitSignal("focus-identity")}
        onBlur={() => setTouched((p) => ({ ...p, email: true }))}
        onChange={(e) => {
          const v = e.target.value;
          setRegEmail(v);
          syncRegField("email", { ...regValues, email: v });
        }}
        placeholder="nome@exemplo.test"
      />
      <div className="space-y-2">
        <PasswordInput
          label="Senha (mínimo 6 caracteres)"
          autoComplete="new-password"
          required
          value={regPassword}
          error={regErrors.password}
          validMessage={validMsg("password", "Senha segura atendida.")}
          onVisibilityChange={(vis) => emitSignal(vis ? "password-visible" : "focus-password")}
          onFocus={() => emitSignal("focus-password")}
          onBlur={() => setTouched((p) => ({ ...p, password: true }))}
          onChange={(e) => {
            const v = e.target.value;
            setRegPassword(v);
            const next = { ...regValues, password: v };
            syncRegField("password", next);
            if (touched.confirmPassword || regConfirm.length > 0) syncRegField("confirmPassword", next, true);
          }}
        />
        <ul aria-label="Requisitos de senha" className="grid gap-1 rounded-md border border-[#223930] bg-[#09120f] p-2.5 text-xs">
          {passwordCheck.rules.map((r) => (
            <li key={r.id} className={r.ok ? "flex items-center gap-1.5 font-medium text-[#10c27a]" : "flex items-center gap-1.5 text-[#b4bcd0]"}>
              {r.ok ? <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" /> : <Circle aria-hidden="true" className="h-3.5 w-3.5 opacity-65" />}
              <span>{r.label}</span>
            </li>
          ))}
        </ul>
      </div>
      <PasswordInput
        label="Confirmar senha"
        autoComplete="new-password"
        required
        value={regConfirm}
        error={regErrors.confirmPassword}
        validMessage={validMsg("confirmPassword", "As senhas conferem.")}
        onFocus={() => emitSignal("focus-password")}
        onBlur={() => setTouched((p) => ({ ...p, confirmPassword: true }))}
        onChange={(e) => {
          const v = e.target.value;
          setRegConfirm(v);
          syncRegField("confirmPassword", { ...regValues, confirmPassword: v });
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
          value={birthYear}
          error={regErrors.declaredBirthYear}
          onChange={(e) => {
            const v = e.target.value;
            setTouched((p) => ({ ...p, declaredBirthYear: true }));
            setBirthYear(v);
            syncRegField("declaredBirthYear", { ...regValues, declaredBirthYear: v }, true);
          }}
        />
        <Select
          label="Região sintética"
          value={regionCode}
          error={regErrors.regionCode}
          onChange={(e) => {
            const v = e.target.value;
            setTouched((p) => ({ ...p, regionCode: true }));
            setRegionCode(v);
            syncRegField("regionCode", { ...regValues, regionCode: v }, true);
          }}
        >
          <option value="BR-LAB">BR-LAB (Elegível)</option>
          <option value="EU-LAB">EU-LAB (Elegível)</option>
          <option value="RESTRICTED-01">RESTRICTED-01 (Restrita)</option>
        </Select>
      </div>
      <CheckboxField
        label="Li e aceito os Termos de Uso do ambiente experimental (créditos FCRED, sem valor real)."
        checked={terms}
        error={regErrors.termsAccepted}
        onChange={(e) => {
          const v = e.target.checked;
          setTouched((p) => ({ ...p, termsAccepted: true }));
          setTerms(v);
          syncRegField("termsAccepted", { ...regValues, termsAccepted: v }, true);
        }}
      />
      <button
        type="submit"
        disabled={busy}
        className="auth18-cta-emerald inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55"
      >
        <span>{busy ? "Cadastrando..." : "Cadastrar"}</span>
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </button>
    </form>
  );
}
