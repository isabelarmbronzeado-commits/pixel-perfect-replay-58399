import { describe, it, expect } from "vitest";
import { podeCompartilharCliente, podeExcluirDocumentoCliente } from "./acesso-privado";

describe("Clientes compartilhados", () => {
  it("dona exclui qualquer documento do cliente", () => {
    expect(podeExcluirDocumentoCliente({ enviado_por: "outra" }, "dona", "dona")).toBe(true);
  });
  it("quem recebeu o cliente exclui só os documentos que enviou", () => {
    expect(podeExcluirDocumentoCliente({ enviado_por: "colega" }, "dona", "colega")).toBe(true);
    expect(podeExcluirDocumentoCliente({ enviado_por: "dona" }, "dona", "colega")).toBe(false);
  });
  it("só a dona (ou quem cadastra um cliente novo) escolhe o compartilhamento", () => {
    expect(podeCompartilharCliente("dona", "dona")).toBe(true);
    expect(podeCompartilharCliente(undefined, "dona")).toBe(true);
    expect(podeCompartilharCliente("dona", "colega")).toBe(false);
    expect(podeCompartilharCliente("dona", undefined)).toBe(false);
  });
});
