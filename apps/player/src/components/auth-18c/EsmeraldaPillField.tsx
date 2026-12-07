"use client";

import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface PillBaseProps {
  label: string;
  icon: ReactNode;
  error?: string;
  validMessage?: string;
}

export function EsmeraldaPillInput({
  label,
  icon,
  error,
  validMessage,
  isPassword = false,
  onVisibilityChange,
  id,
  className,
  disabled,
  ...rest
}: PillBaseProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
    type?: string;
    isPassword?: boolean;
    onVisibilityChange?: (visible: boolean) => void;
  }) {
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = error ? `${inputId}-error` : undefined;
  const validId = !error && validMessage ? `${inputId}-valid` : undefined;
  const describedBy = [errorId, validId].filter(Boolean).join(" ") || undefined;
  const inputType = isPassword ? (visible ? "text" : "password") : rest.type ?? "text";

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <div
        className={cn(
          "eb-pill-shell relative flex items-center px-3.5",
          error ? "eb-pill-shell-error" : validMessage ? "eb-pill-shell-valid" : "",
        )}
      >
        <span aria-hidden="true" className="mr-2.5 flex shrink-0 items-center text-[#9fc1b2]">
          {icon}
        </span>
        <input
          id={inputId}
          type={inputType}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "min-h-12 w-full bg-transparent py-2 text-sm text-[#f5f7f4] placeholder:text-[#9ec2b2] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55",
            isPassword || validMessage ? "pr-11" : "pr-1",
            className,
          )}
          {...rest}
        />
        {!isPassword && !error && validMessage ? (
          <CheckCircle2
            aria-hidden="true"
            className="pointer-events-none absolute right-3.5 h-4 w-4 shrink-0 text-[#10c27a]"
          />
        ) : null}
        {isPassword ? (
          <button
            type="button"
            disabled={disabled}
            aria-label={visible ? "Ocultar caracteres digitados" : "Mostrar caracteres digitados"}
            aria-pressed={visible}
            onClick={() => {
              const next = !visible;
              setVisible(next);
              onVisibilityChange?.(next);
            }}
            className="absolute right-1 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#b4d0c3] transition-transform duration-150 active:scale-95 hover:text-[#f5f7f4]"
          >
            {visible ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="pl-3.5 text-xs font-medium text-[#ff9aa0]">
          {error}
        </p>
      ) : validMessage ? (
        <p id={validId} className="sr-only">
          {validMessage}
        </p>
      ) : null}
    </div>
  );
}

export function EsmeraldaPillSelect({
  label,
  icon,
  error,
  id,
  className,
  children,
  ...rest
}: PillBaseProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const errorId = error ? `${selectId}-error` : undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={selectId} className="sr-only">
        {label}
      </label>
      <div className={cn("eb-pill-shell relative flex items-center px-3.5", error ? "eb-pill-shell-error" : "")}>
        <span aria-hidden="true" className="mr-2.5 flex shrink-0 items-center text-[#9fc1b2]">
          {icon}
        </span>
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={cn(
            "min-h-12 w-full cursor-pointer bg-transparent py-2 pr-2 text-sm text-[#f5f7f4] focus:outline-none",
            className,
          )}
          {...rest}
        >
          {children}
        </select>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="pl-3.5 text-xs font-medium text-[#ff9aa0]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
