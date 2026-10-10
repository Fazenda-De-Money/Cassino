import { describe, expect, it } from "vitest";
import {
  evaluatePasswordRules,
  validateConfirmPassword,
  validateDeclaredBirthYear,
  validateEmail,
  validateFirstName,
  validateLastName,
  validatePassword,
  validateRegionCode,
  validateRegisterForm,
  validateTermsAccepted,
} from "@/lib/validation/register-validation";

describe("Validação imediata de cadastro", () => {
  it("valida nome e sobrenome rejeitando curto, números, tags HTML e CPF real", () => {
    expect(validateFirstName("A")).toBeDefined();
    expect(validateFirstName("Lucas123")).toBeDefined();
    expect(validateFirstName("<script>alert(1)</script>")).toBeDefined();
    expect(validateLastName("123.456.789-00")).toBeDefined();
    expect(validateFirstName("Lucas")).toBeUndefined();
    expect(validateLastName("Almeida")).toBeUndefined();
  });

  it("valida e-mail rejeitando espaços e formatos inválidos", () => {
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
    expect(validateConfirmPassword("Salombras", "OutraSenha")).toBeDefined();
    expect(validateConfirmPassword("Salombras", "Salombras")).toBeUndefined();

    expect(validateDeclaredBirthYear("2015", 2026)).toContain("maiores de 18");
    expect(validateDeclaredBirthYear("2002", 2026)).toBeUndefined();

    expect(validateRegionCode("RESTRICTED-01")).toContain("RESTRICTED-01");
    expect(validateRegionCode("BR-LAB")).toBeUndefined();

    expect(validateTermsAccepted(false)).toBeDefined();
    expect(validateTermsAccepted(true)).toBeUndefined();
  });

  it("valida formulário completo apenas com nome, sobrenome, e-mail e senha", () => {
    const errors = validateRegisterForm(
      {
        firstName: "Lucas",
        lastName: "Almeida",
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
