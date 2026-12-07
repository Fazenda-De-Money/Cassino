"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Calendar, Check, CheckCircle2, Globe, Lock, Mail, User } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import {
  evaluatePasswordRules,
  validateRegisterField,
  validateRegisterForm,
  type RegisterErrors,
  type RegisterFieldName,
  type RegisterFormValues,
} from "@/lib/validation/register-validation";
import { EsmeraldaPillInput, EsmeraldaPillSelect } from "./EsmeraldaPillField";
import type { SceneSignal } from "./types";

interface PlayerRegisterFormProps {
  busy: boolean;
  setBusy: (v: boolean) => void;
  setBannerError: (msg: string | null) => void;
  emitSignal: (s: SceneSignal) => void;
  onRegistered: (email: string) => void;
}

const RULE_CHIP_LABELS: Record<"minLength" | "uppercase" | "lowercase", string> = {
  minLength: "6+ caracteres",
  uppercase: "1 maiúscula",
  lowercase: "1 minúscula",
};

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
      setBannerError("Corrija os campos assinalados antes de cadastrar.");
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
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <EsmeraldaPillInput
          label="Nome"
          icon={<User className="h-4 w-4" />}
          autoComplete="given-name"
          required
          value={firstName}
          error={regErrors.firstName}
          validMessage={validMsg("firstName", "Nome válido")}
          onFocus={() => emitSignal("focus-identity")}
          onBlur={() => setTouched((p) => ({ ...p, firstName: true }))}
          onChange={(e) => {
            const v = e.target.value;
            setFirstName(v);
            syncRegField("firstName", { ...regValues, firstName: v });
          }}
          placeholder="Nome"
        />
        <EsmeraldaPillInput
          label="Sobrenome"
          icon={<User className="h-4 w-4" />}
          autoComplete="family-name"
          required
          value={lastName}
          error={regErrors.lastName}
          validMessage={validMsg("lastName", "Sobrenome válido")}
          onFocus={() => emitSignal("focus-identity")}
          onBlur={() => setTouched((p) => ({ ...p, lastName: true }))}
          onChange={(e) => {
            const v = e.target.value;
            setLastName(v);
            syncRegField("lastName", { ...regValues, lastName: v });
          }}
          placeholder="Sobrenome"
        />
      </div>

      <EsmeraldaPillInput
        label="E-mail"
        icon={<Mail className="h-4 w-4" />}
        type="email"
        autoComplete="email"
        required
        value={regEmail}
        error={regErrors.email}
        validMessage={validMsg("email", "E-mail válido")}
        onFocus={() => emitSignal("focus-identity")}
        onBlur={() => setTouched((p) => ({ ...p, email: true }))}
        onChange={(e) => {
          const v = e.target.value;
          setRegEmail(v);
          syncRegField("email", { ...regValues, email: v });
        }}
        placeholder="E-mail"
      />

      <div className="space-y-1.5">
        <EsmeraldaPillInput
          label="Senha (mínimo 6 caracteres)"
          icon={<Lock className="h-4 w-4" />}
          isPassword
          autoComplete="new-password"
          required
          value={regPassword}
          error={regErrors.password}
          validMessage={validMsg("password", "Senha forte atendida")}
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
          placeholder="Senha (mín. 6 caracteres)"
        />
        <ul aria-label="Requisitos de senha" className="flex flex-wrap gap-1.5 px-1">
          {passwordCheck.rules.map((r) => (
            <li
              key={r.id}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-150 ${
                r.ok
                  ? "border-[#10c27a]/65 bg-[#10c27a]/18 text-[#74f5be]"
                  : "border-[#2a4a3d] bg-[#081510]/80 text-[#9fc1b2]"
              }`}
            >
              {r.ok ? <CheckCircle2 aria-hidden="true" className="h-3 w-3" /> : null}
              <span>{RULE_CHIP_LABELS[r.id]}</span>
            </li>
          ))}
        </ul>
      </div>

      <EsmeraldaPillInput
        label="Confirmar senha"
        icon={<Lock className="h-4 w-4" />}
        isPassword
        autoComplete="new-password"
        required
        value={regConfirm}
        error={regErrors.confirmPassword}
        validMessage={validMsg("confirmPassword", "Senhas conferem")}
        onFocus={() => emitSignal("focus-password")}
        onBlur={() => setTouched((p) => ({ ...p, confirmPassword: true }))}
        onChange={(e) => {
          const v = e.target.value;
          setRegConfirm(v);
          syncRegField("confirmPassword", { ...regValues, confirmPassword: v });
        }}
        placeholder="Confirmar senha"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <EsmeraldaPillInput
          label="Ano declarado"
          icon={<Calendar className="h-4 w-4" />}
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
          placeholder="Ano (ex: 1995)"
        />
        <EsmeraldaPillSelect
          label="Região sintética"
          icon={<Globe className="h-4 w-4" />}
          value={regionCode}
          error={regErrors.regionCode}
          onChange={(e) => {
            const v = e.target.value;
            setTouched((p) => ({ ...p, regionCode: true }));
            setRegionCode(v);
            syncRegField("regionCode", { ...regValues, regionCode: v }, true);
          }}
        >
          <option value="BR-LAB" className="bg-[#0b1411] text-[#f5f7f4]">BR-LAB (Elegível)</option>
          <option value="EU-LAB" className="bg-[#0b1411] text-[#f5f7f4]">EU-LAB (Elegível)</option>
          <option value="RESTRICTED-01" className="bg-[#0b1411] text-[#f5f7f4]">RESTRICTED-01 (Restrita)</option>
        </EsmeraldaPillSelect>
      </div>

      <div className="space-y-1">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-1 text-xs leading-snug text-[#d4e4dc]">
          <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
            <input
              type="checkbox"
              checked={terms}
              onChange={(e) => {
                const v = e.target.checked;
                setTouched((p) => ({ ...p, termsAccepted: true }));
                setTerms(v);
                syncRegField("termsAccepted", { ...regValues, termsAccepted: v }, true);
              }}
              className="peer h-5 w-5 cursor-pointer appearance-none rounded border border-[#2d5846] bg-[#081510] checked:border-[#10c27a] checked:bg-[#10c27a]"
            />
            <Check aria-hidden="true" className="pointer-events-none absolute h-3.5 w-3.5 text-[#03190f] opacity-0 peer-checked:opacity-100" />
          </span>
          <span>
            Li e aceito os <span className="font-medium text-[#d9b56a]">Termos de Uso</span> e a{" "}
            <span className="font-medium text-[#d9b56a]">Política de Privacidade</span>
          </span>
        </label>
        {regErrors.termsAccepted ? (
          <p role="alert" className="pl-2 text-xs font-medium text-[#ff9aa0]">
            {regErrors.termsAccepted}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={busy}
        className="eb-pill-cta inline-flex w-full items-center justify-center gap-2 px-6 text-sm disabled:cursor-not-allowed disabled:opacity-55"
      >
        <span>{busy ? "Cadastrando..." : "Cadastrar"}</span>
        <ArrowRight aria-hidden="true" className="h-4 w-4" />
      </button>
    </form>
  );
}
