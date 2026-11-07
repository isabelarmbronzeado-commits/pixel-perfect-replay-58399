import { describe, expect, it } from "vitest";
import { validarArquivoCliente } from "./cliente-documentos";
describe("Limites de anexos do cliente", () => {
  it("aceita PDF de até 20 MB com extensão maiúscula", () => {
    expect(validarArquivoCliente({ name: "Contrato.PDF", size: 20971520 })).toBe("pdf");
  });
  it("bloqueia arquivos acima do limite e nomes inseguros", () => {
    expect(() => validarArquivoCliente({ name: "Contrato.pdf", size: 20971521 })).toThrow("20 MB");
    expect(() => validarArquivoCliente({ name: "../Contrato.pdf", size: 12 })).toThrow("nome");
    expect(() => validarArquivoCliente({ name: "a".repeat(251) + ".pdf", size: 12 })).toThrow(
      "nome",
    );
  });
});
