import { describe, expect, it } from "vitest";
import {
  evaluatePasswordRules,
  validateConfirmPassword,
  validateDeclaredBirthYear,
  validateEmail,
  validateFirstName,
  validateLastName,
  validatePassword,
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

  it("espelha a política de senha do PAM (12..128, 4 distintos, blocklist, sequências; sem exigir composição)", () => {
    // limites de comprimento
    expect(validatePassword("Abcdefghij1")).toBe("A senha deve ter entre 12 e 128 caracteres."); // 11
    expect(validatePassword("x".repeat(64) + "yzw" + "q".repeat(62))).toBe("A senha deve ter entre 12 e 128 caracteres."); // 129
    expect(validatePassword("ab12".repeat(32))).toBeUndefined(); // 128
    // diversidade, blocklist e sequência — mesmas mensagens do servidor
    expect(validatePassword("aaaaaaaaaaab")).toBe("A senha deve conter ao menos 4 caracteres distintos.");
    expect(validatePassword("Esmeralda123")).toBe("Senha encontrada em lista de credenciais fracas conhecidas.");
    expect(validatePassword("corezero2026")).toBe("Senha encontrada em lista de credenciais fracas conhecidas.");
    expect(validatePassword("123456789012")).toBe("Senha encontrada em lista de credenciais fracas conhecidas.");
    expect(validatePassword("bcdefghijklm")).toBe("A senha não pode ser apenas uma sequência previsível de teclado ou caracteres.");
    // frases-passe, espaços e Unicode aceitos sem maiúscula/dígito/símbolo
    expect(validatePassword("passaro azul pousou no telhado")).toBeUndefined();
    expect(validatePassword("pássaro açaí éçãõ")).toBeUndefined();

    const weak = evaluatePasswordRules("abc");
    expect(weak.allSatisfied).toBe(false);
    expect(weak.rules.find((r) => r.id === "minLength")?.ok).toBe(false);
    const strong = evaluatePasswordRules("passaro azul pousou no telhado");
    expect(strong.allSatisfied).toBe(true);
    expect(evaluatePasswordRules("esmeralda2026").allSatisfied).toBe(false);
  });

  it("valida confirmação de senha, idade >= 18 e termos", () => {
    expect(validateConfirmPassword("Salombras", "OutraSenha")).toBeDefined();
    expect(validateConfirmPassword("Salombras", "Salombras")).toBeUndefined();

    expect(validateDeclaredBirthYear("2015", 2026)).toContain("maiores de 18");
    expect(validateDeclaredBirthYear("2002", 2026)).toBeUndefined();

    expect(validateTermsAccepted(false)).toBeDefined();
    expect(validateTermsAccepted(true)).toBeUndefined();
  });

  it("valida formulário completo apenas com nome, sobrenome, e-mail e senha", () => {
    const errors = validateRegisterForm({
      firstName: "Lucas",
      lastName: "Almeida",
      email: "teste4@teste.com",
      password: "Salombras do vale",
      confirmPassword: "Salombras do vale",
      termsAccepted: true,
    });
    expect(errors).toEqual({});
  });
});
