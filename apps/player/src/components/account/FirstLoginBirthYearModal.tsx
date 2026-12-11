"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Calendar, CheckCircle2, LogOut } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AUTH_QUERY_KEYS, invalidateAuthSession } from "@/lib/auth/session-query";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { validateDeclaredBirthYear } from "@/lib/validation/register-validation";
import { useUiStore } from "@/stores/ui-store";

interface FirstLoginBirthYearModalProps {
  open: boolean;
  onLogout: () => Promise<void>;
}

/** Solicita o ano de nascimento apenas no primeiro acesso à conta autenticada. */
export function FirstLoginBirthYearModal({ open, onLogout }: FirstLoginBirthYearModalProps) {
  const titleId = useId();
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const [birthYear, setBirthYear] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => inputRef.current?.focus());
  }, [open]);

  if (!open) return null;

  const isValid = birthYear.length === 4 && !validateDeclaredBirthYear(birthYear);

  function syncValidation(raw: string, force = false) {
    const clean = raw.replace(/\D/g, "").slice(0, 4);
    setBirthYear(clean);
    if (force || touched || clean.length === 4) {
      setError(validateDeclaredBirthYear(clean));
    } else if (error) {
      setError(undefined);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setTouched(true);
    const validationError = validateDeclaredBirthYear(birthYear);
    setError(validationError);
    if (validationError) return;

    setBusy(true);
    try {
      await playerFetch("/api/pam/profile", {
        method: "PATCH",
        body: JSON.stringify({ declaredBirthYear: Number.parseInt(birthYear, 10) }),
      });
      await Promise.all([
        invalidateAuthSession(queryClient),
        queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.pamProfile }),
      ]);
      pushToast({ kind: "success", title: "Ano de nascimento confirmado" });
      setBirthYear("");
      setTouched(false);
      setError(undefined);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Não foi possível confirmar o ano de nascimento.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#10C27A]/35 bg-[#0B1411] p-6 text-[#F5F7F4] shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D9B56A]">
          Primeiro acesso · Verificação de idade
        </p>
        <h2 id={titleId} className="mt-1.5 text-xl font-bold text-[#F5F7F4]">
          Informe seu ano de nascimento
        </h2>
        <p className="mt-1.5 text-sm text-[#b9d0c5]">
          Para liberar sua conta pela primeira vez, confirme em que ano você nasceu (mínimo 18 anos).
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor={inputId} className="block text-xs font-semibold text-[#d4e4dc]">
              Ano de nascimento
            </label>
            <div
              className={`flex items-center rounded-full border bg-[#06100c] px-4 transition-colors ${
                error
                  ? "border-[#ff8a92]"
                  : isValid
                    ? "border-[#10C27A]"
                    : "border-[#2a4a3d] focus-within:border-[#10C27A]"
              }`}
            >
              <Calendar aria-hidden="true" className="mr-2.5 h-4 w-4 shrink-0 text-[#9fc1b2]" />
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                inputMode="numeric"
                autoComplete="bday-year"
                maxLength={4}
                required
                value={birthYear}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onBlur={() => {
                  setTouched(true);
                  setError(validateDeclaredBirthYear(birthYear));
                }}
                onChange={(e) => syncValidation(e.target.value)}
                placeholder="Ex: 1995"
                className="min-h-12 w-full bg-transparent py-2 text-sm text-[#F5F7F4] placeholder:text-[#6f8f81] focus:outline-none"
              />
            </div>
            {error ? (
              <p id={errorId} role="alert" className="pl-2 text-xs font-medium text-[#ff9aa0]">
                {error}
              </p>
            ) : isValid ? (
              <p role="status" className="inline-flex items-center gap-1 pl-2 text-xs font-medium text-[#7ef4c2]">
                <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                Maior de 18 anos confirmado
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row-reverse">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-[#10C27A] px-5 text-sm font-bold text-[#041A10] transition-colors hover:bg-[#19d388] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Confirmando..." : "Confirmar e continuar"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onLogout()}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#2a4a3d] bg-transparent px-4 text-xs font-semibold text-[#c7dbd1] transition-colors hover:border-[#D9B56A]/60 hover:text-[#F5F7F4]"
            >
              <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Sair da conta</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
