import { describe, expect, it } from "vitest";
import { cadastroPendente, validarCadastroMembro } from "./membros";

describe("validarCadastroMembro", () => {
  it("exige nome completo", () => {
    expect(validarCadastroMembro({ nome: "   ", oabNumero: "", oabUf: "" })).toEqual({
      nome: "Informe o nome completo.",
    });
  });

  it("aceita OAB em branco", () => {
    expect(validarCadastroMembro({ nome: "Alexandre Bronzeado", oabNumero: "", oabUf: "" })).toEqual({});
  });

  it("aceita número e UF válidos", () => {
    expect(
      validarCadastroMembro({ nome: "Alexandre Bronzeado", oabNumero: "123456", oabUf: "pb" }),
    ).toEqual({});
  });

  it("recusa UF fora de 2 letras", () => {
    expect(validarCadastroMembro({ nome: "A B", oabNumero: "123456", oabUf: "PBRA" })).toEqual({
      oabUf: "UF deve ter 2 letras (ex.: PB).",
    });
  });

  it("recusa número da OAB sem dígitos suficientes", () => {
    expect(validarCadastroMembro({ nome: "A B", oabNumero: "12", oabUf: "PB" })).toEqual({
      oabNumero: "Número da OAB inválido.",
    });
  });

  it("aponta nome e UF ao mesmo tempo", () => {
    expect(validarCadastroMembro({ nome: "", oabNumero: "", oabUf: "1" })).toEqual({
      nome: "Informe o nome completo.",
      oabUf: "UF deve ter 2 letras (ex.: PB).",
    });
  });
});

describe("cadastroPendente", () => {
  it("marca perfil sem nome", () => {
    expect(cadastroPendente({ nome_completo: "" })).toBe(true);
    expect(cadastroPendente({ nome_completo: "Isabela Bronzeado" })).toBe(false);
  });
});
