export type RegisterFieldName =
  | "displayName"
  | "syntheticHandle"
  | "email"
  | "password"
  | "confirmPassword"
  | "declaredBirthYear"
  | "regionCode"
  | "termsAccepted";

export type RegisterErrors = Partial<Record<RegisterFieldName, string>>;

export interface RegisterFormValues {
  displayName: string;
  syntheticHandle: string;
  email: string;
  password: string;
  confirmPassword: string;
  declaredBirthYear: string;
  regionCode: string;
  termsAccepted: boolean;
}

export interface PasswordRuleCheck {
  id: "minLength" | "uppercase" | "lowercase";
  label: string;
  ok: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE_CHAR_RE = /^[a-zA-Z0-9_.-]+$/;
const DANGEROUS_HTML_RE = /<\s*\/?\s*(script|iframe|object|embed|svg|img|style|link|meta)|on\w+\s*=|javascript\s*:/i;
const REAL_CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
const REAL_SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/;
const ELIGIBLE_REGIONS = new Set(["BR-LAB", "EU-LAB"]);

export const COMMON_WEAK_PASSWORDS = new Set([
  "password123!",
  "admin12345!",
  "qwerty1234!",
  "1234567890!",
  "igaming123!",
  "letmein123!",
  "welcome123!",
]);

export function slugifyHandle(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
}

export function evaluatePasswordRules(password: string): {
  rules: PasswordRuleCheck[];
  satisfiedCount: number;
  allSatisfied: boolean;
} {
  const rules: PasswordRuleCheck[] = [
    { id: "minLength", label: "Mínimo de 6 caracteres", ok: password.length >= 6 && password.length <= 128 },
    { id: "uppercase", label: "Pelo menos 1 letra maiúscula (A-Z)", ok: /[A-Z]/.test(password) },
    { id: "lowercase", label: "Pelo menos 1 letra minúscula (a-z)", ok: /[a-z]/.test(password) },
  ];
  const satisfiedCount = rules.filter((r) => r.ok).length;
  return { rules, satisfiedCount, allSatisfied: satisfiedCount === rules.length };
}

export function validateDisplayName(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "Informe um nome de exibição.";
  if (DANGEROUS_HTML_RE.test(trimmed) || REAL_CPF_RE.test(trimmed) || REAL_SSN_RE.test(trimmed)) {
    return "Não use tags HTML nem CPF ou documento real.";
  }
  if (trimmed.length < 2) return "Informe ao menos 2 caracteres.";
  if (trimmed.length > 80) return "Máximo de 80 caracteres.";
  return undefined;
}

export function validateSyntheticHandle(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "Informe um identificador sintético (handle).";
  if (/\s/.test(trimmed) || !HANDLE_CHAR_RE.test(trimmed)) {
    return "Caractere não permitido: use apenas letras, números, ponto (.), hífen (-) ou underscore (_).";
  }
  if (trimmed.length < 3) return "Informe ao menos 3 caracteres.";
  if (trimmed.length > 32) return "Máximo de 32 caracteres.";
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "Informe um e-mail sintético.";
  if (/\s/.test(trimmed)) return "E-mail não pode conter espaços.";
  if (DANGEROUS_HTML_RE.test(trimmed)) return "Caractere não permitido no e-mail.";
  if (!EMAIL_RE.test(trimmed) || trimmed.length > 120) return "Informe um e-mail sintético válido.";
  return undefined;
}

export function validatePassword(value: string): string | undefined {
  if (value.length === 0) return "Informe uma senha segura.";
  if (value.length > 128) return "A senha deve ter no máximo 128 caracteres.";

  const missing: string[] = [];
  if (value.length < 6) missing.push("mínimo 6 caracteres");
  if (!/[A-Z]/.test(value)) missing.push("1 letra maiúscula");
  if (!/[a-z]/.test(value)) missing.push("1 letra minúscula");

  if (missing.length > 0) {
    return `Falta na senha: ${missing.join(", ")}.`;
  }
  if (COMMON_WEAK_PASSWORDS.has(value.toLowerCase())) {
    return "Senha encontrada em lista de credenciais fracas conhecidas.";
  }
  return undefined;
}

export function validateConfirmPassword(password: string, confirmPassword: string): string | undefined {
  if (confirmPassword.length === 0) return "Confirme a senha digitada.";
  if (confirmPassword !== password) return "As senhas informadas não conferem.";
  return undefined;
}

export function validateDeclaredBirthYear(
  rawYear: string,
  currentYear: number = new Date().getUTCFullYear(),
): string | undefined {
  const trimmed = rawYear.trim();
  if (!/^\d{4}$/.test(trimmed)) {
    return "Informe um ano válido com 4 dígitos.";
  }
  const year = Number.parseInt(trimmed, 10);
  if (year < 1920 || year > currentYear) {
    return `Informe um ano entre 1920 e ${currentYear}.`;
  }
  if (currentYear - year < 18) {
    return `Cadastro restrito a maiores de 18 anos (ano máximo: ${currentYear - 18}).`;
  }
  return undefined;
}

export function validateRegionCode(regionCode: string): string | undefined {
  if (regionCode === "RESTRICTED-01") {
    return "Região RESTRICTED-01 não é elegível para cadastro.";
  }
  if (!ELIGIBLE_REGIONS.has(regionCode)) {
    return "Selecione uma região sintética elegível.";
  }
  return undefined;
}

export function validateTermsAccepted(accepted: boolean): string | undefined {
  return accepted ? undefined : "Aceite os termos do laboratório para continuar.";
}

export function validateRegisterField(
  field: RegisterFieldName,
  values: RegisterFormValues,
  currentYear: number = new Date().getUTCFullYear(),
): string | undefined {
  switch (field) {
    case "displayName":
      return validateDisplayName(values.displayName);
    case "syntheticHandle":
      return validateSyntheticHandle(values.syntheticHandle);
    case "email":
      return validateEmail(values.email);
    case "password":
      return validatePassword(values.password);
    case "confirmPassword":
      return validateConfirmPassword(values.password, values.confirmPassword);
    case "declaredBirthYear":
      return validateDeclaredBirthYear(values.declaredBirthYear, currentYear);
    case "regionCode":
      return validateRegionCode(values.regionCode);
    case "termsAccepted":
      return validateTermsAccepted(values.termsAccepted);
  }
}

export function validateRegisterForm(
  values: RegisterFormValues,
  currentYear: number = new Date().getUTCFullYear(),
): RegisterErrors {
  const errors: RegisterErrors = {};
  const fields: RegisterFieldName[] = [
    "displayName",
    "syntheticHandle",
    "email",
    "password",
    "confirmPassword",
    "declaredBirthYear",
    "regionCode",
    "termsAccepted",
  ];
  for (const field of fields) {
    const err = validateRegisterField(field, values, currentYear);
    if (err) errors[field] = err;
  }
  return errors;
}
