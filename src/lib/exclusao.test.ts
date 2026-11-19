import { describe, expect, it } from "vitest";
import { mensagemImpedimento } from "./exclusao";

describe("Exclusão de clientes e processos", () => {
  it("permite excluir quando não há vínculos (documentos não bloqueiam)", () => {
    expect(mensagemImpedimento("clientes", { processos: 0, documentos: 3 })).toBeNull();
    expect(mensagemImpedimento("processos", { prazos: 0, compromissos: 0, documentos: 2 })).toBeNull();
  });
  it("bloqueia cliente com processo vinculado", () => {
    expect(mensagemImpedimento("clientes", { processos: 2 })).toBe(
      "Este cliente ainda tem 2 processos vinculados. Exclua ou desvincule esses itens antes de excluí-lo.",
    );
  });
  it("bloqueia processo com prazos, compromissos ou lançamentos", () => {
    expect(mensagemImpedimento("processos", { prazos: 1, compromissos: 2, lancamentos: 1 })).toBe(
      "Este processo ainda tem 1 prazo, 2 compromissos e 1 lançamento financeiro. Exclua ou desvincule esses itens antes de excluí-lo.",
    );
  });
});
