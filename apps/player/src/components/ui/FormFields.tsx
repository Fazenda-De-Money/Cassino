"use client";

import { Check, Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
}

const CONTROL_BASE_CLASS =
  "min-h-11 w-full rounded-md border bg-[var(--background)] px-3.5 py-2 text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] transition-colors duration-150 hover:border-[var(--muted-foreground)] disabled:cursor-not-allowed disabled:opacity-55";

export function Input({
  label,
  hint,
  error,
  id,
  className,
  ...rest
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-semibold text-[var(--foreground)]">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          CONTROL_BASE_CLASS,
          error ? "border-[var(--destructive)]" : "border-[var(--input)]",
          className,
        )}
        {...rest}
      />
      {hint ? (
        <p id={hintId} className="text-xs text-[var(--muted-foreground)]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-semibold text-[var(--destructive)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Campo de senha com alternância acessível de visibilidade (>= 44px) e suporte a gerenciadores. */
export function PasswordInput({
  label,
  hint,
  error,
  id,
  className,
  disabled,
  ...rest
}: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-semibold text-[var(--foreground)]">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={inputId}
          type={visible ? "text" : "password"}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            CONTROL_BASE_CLASS,
            "pr-12",
            error ? "border-[var(--destructive)]" : "border-[var(--input)]",
            className,
          )}
          {...rest}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={visible ? "Ocultar caracteres digitados" : "Mostrar caracteres digitados"}
          aria-pressed={visible}
          onClick={() => setVisible((prev) => !prev)}
          className="absolute right-0.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors duration-150 hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {visible ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
        </button>
      </div>
      {hint ? (
        <p id={hintId} className="text-xs text-[var(--muted-foreground)]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-semibold text-[var(--destructive)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Select({
  label,
  hint,
  error,
  id,
  className,
  children,
  ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const hintId = hint ? `${selectId}-hint` : undefined;
  const errorId = error ? `${selectId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={selectId} className="block text-sm font-semibold text-[var(--foreground)]">
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          CONTROL_BASE_CLASS,
          "cursor-pointer",
          error ? "border-[var(--destructive)]" : "border-[var(--input)]",
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      {hint ? (
        <p id={hintId} className="text-xs text-[var(--muted-foreground)]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-semibold text-[var(--destructive)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Caixa de seleção acessível (>= 44px) para termos e preferências. */
export function CheckboxField({
  label,
  hint,
  error,
  id,
  checked,
  disabled,
  onChange,
  className,
  ...rest
}: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const autoId = useId();
  const boxId = id ?? autoId;
  const hintId = hint ? `${boxId}-hint` : undefined;
  const errorId = error ? `${boxId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("space-y-1", className)}>
      <label
        htmlFor={boxId}
        className={cn(
          "flex min-h-11 cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 transition-colors duration-150",
          error ? "border-[var(--destructive)] bg-[var(--destructive)]/5" : "border-[var(--border)] bg-[var(--background)] hover:border-[var(--muted-foreground)]",
          disabled && "cursor-not-allowed opacity-55",
        )}
      >
        <input
          id={boxId}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={onChange}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="peer sr-only"
          {...rest}
        />
        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 inline-grid h-5 w-5 shrink-0 place-items-center rounded border transition-colors duration-150 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--ring)]",
            checked
              ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
              : "border-[var(--input)] bg-[var(--card)] text-transparent",
          )}
        >
          <Check className="h-3.5 w-3.5 stroke-[3]" />
        </span>
        <span className="text-sm leading-snug text-[var(--foreground)]">{label}</span>
      </label>
      {hint ? (
        <p id={hintId} className="pl-1 text-xs text-[var(--muted-foreground)]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="pl-1 text-xs font-semibold text-[var(--destructive)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
