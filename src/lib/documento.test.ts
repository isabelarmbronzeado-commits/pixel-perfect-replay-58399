import { describe, expect, it } from "vitest";
import { cnpjValido, cpfValido, linkWhatsApp } from "./documento";

describe("CPF/CNPJ", () => {
  it("aceita CPF válido e recusa inválido", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
  });
  it("aceita CNPJ válido e recusa inválido", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-80")).toBe(false);
  });
});

describe("WhatsApp", () => {
  it("adiciona +55 quando falta o DDI", () => {
    expect(linkWhatsApp("(81) 99999-0000")).toBe("https://wa.me/5581999990000");
    expect(linkWhatsApp("123")).toBeNull();
  });
});
