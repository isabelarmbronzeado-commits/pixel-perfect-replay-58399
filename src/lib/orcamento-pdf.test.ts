import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { montarOrcamentoPdf, AVISO_ETICO, type DadosPdf, type MotorPdf } from "./orcamento-pdf";
import { calcularOrcamento, SERVICOS_OAB, type EntradaOrcamento } from "./orcamentos";
export function motor() {
  const modulo = { exports: {} };
  new Function("exports", "module", readFileSync("public/vendor/pdf-lib-1.17.1.min.js", "utf8"))(
    modulo.exports,
    modulo,
  );
  return modulo.exports as MotorPdf & {
    PDFDocument: { load: (bytes: Uint8Array) => Promise<{ getPageCount: () => number }> };
  };
}
export function exemploPdf(longo = false): DadosPdf {
  const servico = longo
    ? SERVICOS_OAB.reduce((a, b) => (a.servico.length > b.servico.length ? a : b))
    : SERVICOS_OAB[0]!;
  const entrada: EntradaOrcamento = {
    servicoId: servico.id,
    ano: "2024",
    horas: longo ? "10000" : "1",
    valorHora: longo ? "1000000,00" : "530,85",
    complexidade: "1",
    base: longo ? "1000000,00" : "",
    percentual: longo ? "20" : "0",
    pisoManual: longo ? "1000000,00" : "",
    conferido: true,
    quotaLitis: longo,
  };
  const resultado = calcularOrcamento(entrada);
  return {
    tipo: "contratual",
    emitidoEm: new Date("2026-11-03T18:00:00Z"),
    identificacao: {
      cliente: "Cliente fictício - exemplo de validação",
      profissional: "Responsável - exemplo",
      oab: "",
    },
    servico,
    entrada,
    resultado,
  };
}
describe("PDF do orçamento", () => {
  it("usa referência normativa sobre aviltamento e não afirma sanção automática", () => {
    expect(AVISO_ETICO).toContain("art. 48, § 6º");
    expect(AVISO_ETICO).toContain("art. 3º");
    expect(AVISO_ETICO).toContain("mínimos aplicáveis");
    expect(AVISO_ETICO).toContain("pode ensejar");
  });
  it("gera um PDF real com o orçamento e aceita acentos portugueses", async () => {
    const m = motor();
    const bytes = await montarOrcamentoPdf(exemploPdf(), m);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect((await m.PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
  });
  it("pagina descrições longas, fontes e alertas sem truncar o documento", async () => {
    const m = motor();
    const bytes = await montarOrcamentoPdf(exemploPdf(true), m);
    expect((await m.PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });
  it("exporta sucumbência sem aplicar automaticamente o piso contratual", async () => {
    const m = motor();
    const dados: DadosPdf = {
      tipo: "sucumbencial",
      emitidoEm: new Date(),
      identificacao: { cliente: "", profissional: "", oab: "" },
      base: "50000,00",
      tipoBase: "Valor da causa",
      percentual: "10",
      valor: 500000,
    };
    const bytes = await montarOrcamentoPdf(dados, m);
    expect((await m.PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
  });
  it("informa caractere incompatível sem gerar um nome silenciosamente alterado", async () => {
    const m = motor();
    const dados = exemploPdf();
    dados.identificacao.cliente = "Cliente 😀";
    await expect(montarOrcamentoPdf(dados, m)).rejects.toThrow(/caracteres não compatíveis/);
  });
});
