export type RegisterFieldName =
  | "firstName"
  | "lastName"
  | "email"
  | "password"
  | "confirmPassword"
  | "termsAccepted";

export type RegisterErrors = Partial<Record<RegisterFieldName, string>>;

export interface RegisterFormValues {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
}

export interface PasswordRuleCheck {
  id: "minLength" | "distinct" | "notCommon";
  label: string;
  ok: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DANGEROUS_HTML_RE = /<\s*\/?\s*(script|iframe|object|embed|svg|img|style|link|meta)|on\w+\s*=|javascript\s*:/i;
const REAL_CPF_RE = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
const REAL_SSN_RE = /\b\d{3}-\d{2}-\d{4}\b/;

// Espelho exato de validatePasswordStrength (apps/backoffice/src/lib/security/argon2.ts), que é a
// autoridade: 12..128 caracteres, >= 4 distintos, blocklist e sequências triviais. Frases-passe,
// espaços e Unicode são aceitos; composição (maiúscula/dígito/símbolo) não é exigida.
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const COMMON_WEAK_PASSWORDS = new Set([
  "password123!",
  "password1234",
  "admin12345!",
  "admin123456!",
  "qwerty1234!",
  "qwerty123456",
  "qwertyuiopas",
  "1234567890!",
  "123456789012",
  "abcdefghijkl",
  "igaming123!",
  "letmein123!",
  "letmein12345",
  "welcome123!",
  "welcome12345",
  "corezero123!",
  "corezero2026",
  "esmeralda123",
  "esmeralda2026",
  "esmeraldabet",
  "nobrebet",
  "labzero#2026",
]);

const TRIVIAL_SEQUENCES = [
  "0123456789",
  "9876543210",
  "abcdefghijklmnopqrstuvwxyz",
  "qwertyuiopasdfghjklzxcvbnm",
];

function isCommonOrTrivial(password: string): boolean {
  const normalized = password.trim().toLowerCase().replace(/\s+/g, "");
  return (
    COMMON_WEAK_PASSWORDS.has(password.toLowerCase()) ||
    COMMON_WEAK_PASSWORDS.has(normalized) ||
    TRIVIAL_SEQUENCES.some((seq) => seq.includes(normalized))
  );
}

/** Mesma decisão e mesmas mensagens do PAM; null = senha aceita. */
export function passwordPolicyError(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    return "A senha deve ter entre 12 e 128 caracteres.";
  }
  const normalized = password.trim().toLowerCase().replace(/\s+/g, "");
  const distinct = new Set([...password]).size;
  if (normalized.length < 12 && distinct < 4) return "A senha não pode ser composta apenas por espaços repetidos.";
  if (distinct < 4) return "A senha deve conter ao menos 4 caracteres distintos.";
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase()) || COMMON_WEAK_PASSWORDS.has(normalized)) {
    return "Senha encontrada em lista de credenciais fracas conhecidas.";
  }
  if (TRIVIAL_SEQUENCES.some((seq) => seq.includes(normalized))) {
    return "A senha não pode ser apenas uma sequência previsível de teclado ou caracteres.";
  }
  return null;
}

export function evaluatePasswordRules(password: string): {
  rules: PasswordRuleCheck[];
  satisfiedCount: number;
  allSatisfied: boolean;
} {
  const rules: PasswordRuleCheck[] = [
    {
      id: "minLength",
      label: "Entre 12 e 128 caracteres",
      ok: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    },
    { id: "distinct", label: "Pelo menos 4 caracteres diferentes", ok: new Set([...password]).size >= 4 },
    { id: "notCommon", label: "Não é senha comum nem sequência", ok: password.length > 0 && !isCommonOrTrivial(password) },
  ];
  const satisfiedCount = rules.filter((r) => r.ok).length;
  return { rules, satisfiedCount, allSatisfied: satisfiedCount === rules.length && passwordPolicyError(password) === null };
}

function validatePersonPart(value: string, label: "nome" | "sobrenome"): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) return `Informe seu ${label}.`;
  if (DANGEROUS_HTML_RE.test(trimmed) || REAL_CPF_RE.test(trimmed) || REAL_SSN_RE.test(trimmed)) {
    return "Não use tags HTML nem CPF ou documento real.";
  }
  if (/\d/.test(trimmed)) {
    return `O ${label} não deve conter números.`;
  }
  if (trimmed.length < 2) return "Informe ao menos 2 caracteres.";
  if (trimmed.length > 40) return "Máximo de 40 caracteres.";
  return undefined;
}

export function validateFirstName(value: string): string | undefined {
  return validatePersonPart(value, "nome");
}

export function validateLastName(value: string): string | undefined {
  return validatePersonPart(value, "sobrenome");
}

export function validateEmail(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "Informe um e-mail válido.";
  if (/\s/.test(trimmed)) return "E-mail não pode conter espaços.";
  if (DANGEROUS_HTML_RE.test(trimmed)) return "Caractere não permitido no e-mail.";
  if (!EMAIL_RE.test(trimmed) || trimmed.length > 120) return "Informe um e-mail válido.";
  return undefined;
}

export function validatePassword(value: string): string | undefined {
  if (value.length === 0) return "Informe uma senha segura.";
  return passwordPolicyError(value) ?? undefined;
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

export function validateTermsAccepted(accepted: boolean): string | undefined {
  return accepted ? undefined : "Aceite os termos do laboratório para continuar.";
}

export function validateRegisterField(
  field: RegisterFieldName,
  values: RegisterFormValues,
): string | undefined {
  switch (field) {
    case "firstName":
      return validateFirstName(values.firstName);
    case "lastName":
      return validateLastName(values.lastName);
    case "email":
      return validateEmail(values.email);
    case "password":
      return validatePassword(values.password);
    case "confirmPassword":
      return validateConfirmPassword(values.password, values.confirmPassword);
    case "termsAccepted":
      return validateTermsAccepted(values.termsAccepted);
  }
}

export function validateRegisterForm(values: RegisterFormValues): RegisterErrors {
  const errors: RegisterErrors = {};
  const fields: RegisterFieldName[] = [
    "firstName",
    "lastName",
    "email",
    "password",
    "confirmPassword",
    "termsAccepted",
  ];
  for (const field of fields) {
    const err = validateRegisterField(field, values);
    if (err) errors[field] = err;
  }
  return errors;
}
