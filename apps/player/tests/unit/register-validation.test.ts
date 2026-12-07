import { describe, expect, it } from "vitest";
import {
  evaluatePasswordRules,
  validateConfirmPassword,
  validateDeclaredBirthYear,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validateRegionCode,
  validateRegisterForm,
  validateSyntheticHandle,
  validateTermsAccepted,
} from "@/lib/validation/register-validation";

describe("Validação imediata de cadastro", () => {
  it("valida nome de exibição rejeitando curto, tags HTML e CPF real", () => {
    expect(validateDisplayName("A")).toBeDefined();
    expect(validateDisplayName("<script>alert(1)</script>")).toBeDefined();
    expect(validateDisplayName("Fulano 123.456.789-00")).toBeDefined();
    expect(validateDisplayName("Salombras")).toBeUndefined();
  });

  it("valida identificador sintético rejeitando espaço e caracteres proibidos", () => {
    expect(validateSyntheticHandle("ab")).toBeDefined();
    expect(validateSyntheticHandle("nome com espaco")).toBeDefined();
    expect(validateSyntheticHandle("user@invalido")).toBeDefined();
    expect(validateSyntheticHandle("salombras_123.ok-1")).toBeUndefined();
  });

  it("valida e-mail sintético rejeitando espaços e formatos inválidos", () => {
    expect(validateEmail("teste4@teste.com ")).toBeUndefined();
    expect(validateEmail("teste 4@teste.com")).toBeDefined();
    expect(validateEmail("sem-arroba")).toBeDefined();
  });

  it("exige senha segura com mínimo 6 caracteres, 1 letra maiúscula e 1 minúscula", () => {
    expect(validatePassword("Abcde")).toContain("mínimo 6 caracteres");
    expect(validatePassword("123456")).toContain("letra maiúscula");
    expect(validatePassword("abcdef")).toContain("letra maiúscula");
    expect(validatePassword("ABCDEF")).toContain("letra minúscula");
    expect(validatePassword("Password123!")).toBeDefined();

    const weakRules = evaluatePasswordRules("abcdef");
    expect(weakRules.allSatisfied).toBe(false);
    expect(weakRules.rules.find((r) => r.id === "uppercase")?.ok).toBe(false);
    expect(weakRules.rules.find((r) => r.id === "lowercase")?.ok).toBe(true);
    expect(weakRules.rules.find((r) => r.id === "minLength")?.ok).toBe(true);

    const strongRules = evaluatePasswordRules("Abcdef");
    expect(strongRules.allSatisfied).toBe(true);
    expect(validatePassword("Abcdef")).toBeUndefined();
    expect(validatePassword("Salombras")).toBeUndefined();
  });

  it("valida confirmação de senha, idade >= 18, região elegível e termos", () => {
    expect(validateConfirmPassword("Salombras#2026", "Outra#2026")).toBeDefined();
    expect(validateConfirmPassword("Salombras#2026", "Salombras#2026")).toBeUndefined();

    expect(validateDeclaredBirthYear("2015", 2026)).toContain("maiores de 18");
    expect(validateDeclaredBirthYear("2002", 2026)).toBeUndefined();

    expect(validateRegionCode("RESTRICTED-01")).toContain("RESTRICTED-01");
    expect(validateRegionCode("BR-LAB")).toBeUndefined();

    expect(validateTermsAccepted(false)).toBeDefined();
    expect(validateTermsAccepted(true)).toBeUndefined();
  });

  it("valida formulário completo retornando vazio quando todos os campos são válidos", () => {
    const errors = validateRegisterForm(
      {
        displayName: "Salombras",
        syntheticHandle: "salombras123",
        email: "teste4@teste.com",
        password: "Salombras",
        confirmPassword: "Salombras",
        declaredBirthYear: "2002",
        regionCode: "BR-LAB",
        termsAccepted: true,
      },
      2026,
    );
    expect(errors).toEqual({});
  });
});
