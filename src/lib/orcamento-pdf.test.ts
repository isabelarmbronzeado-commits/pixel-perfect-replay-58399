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
    percentual: longo ? "20" : "",
    pisoManual: longo ? "1000000,00" : "",
    conferido: true,
    quotaLitis: longo,
  };
  const resultado = calcularOrcamento(entrada);
  return {
    tipo: "contratual",
    destino: "interno",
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
  it("omite os campos opcionais vazios e mantém os dados do piso percentual quando usados", async () => {
    const m = motor();
    const textos: string[] = [];
    const comCaptura: MotorPdf = {
      ...m,
      PDFDocument: {
        async create() {
          const doc = await m.PDFDocument.create();
          const adicionar = doc.addPage.bind(doc);
          doc.addPage = (tamanho) => {
            const pagina = adicionar(tamanho);
            const desenhar = pagina.drawText.bind(pagina);
            pagina.drawText = (texto, opcoes) => {
              textos.push(texto);
              desenhar(texto, opcoes);
            };
            return pagina;
          };
          return doc;
        },
      },
    };
    const modelo = exemploPdf();
    if (modelo.tipo !== "contratual") throw new Error("Esperado orçamento contratual");
    await montarOrcamentoPdf(modelo, comCaptura);
    expect(textos.join(" ")).not.toMatch(
      /Base econômica|Percentual contratual pretendido|Percentual mínimo aplicado/,
    );

    const comPercentual = { ...modelo.entrada, percentual: "20", base: "10.000,00" };
    textos.length = 0;
    await montarOrcamentoPdf(
      { ...modelo, entrada: comPercentual, resultado: calcularOrcamento(comPercentual) },
      comCaptura,
    );
    expect(textos.join(" ")).toContain("Base econômica: R$ 10.000,00");
    expect(textos.join(" ")).toContain("Percentual contratual pretendido (20%)");
    textos.length = 0;
    const resultadoComAlertas = {
      ...calcularOrcamento(comPercentual),
      alertas: ["Alerta de confirmação de teste"],
    };
    await montarOrcamentoPdf(
      { ...modelo, destino: "interno", entrada: comPercentual, resultado: resultadoComAlertas },
      comCaptura,
    );
    expect(textos.join(" ")).toContain("Uso interno do escritório");
    expect(textos.join(" ")).not.toMatch(
      /SIMULAÇÃO PARA REVISÃO|Pontos que exigem revisão|Alerta de confirmação/,
    );
    textos.length = 0;
    const cliente = await montarOrcamentoPdf(
      {
        ...modelo,
        destino: "cliente",
        entrada: comPercentual,
        resultado: resultadoComAlertas,
      },
      comCaptura,
    );
    expect(textos.join(" ")).toContain("Honorários estimados");
    expect(textos.join(" ")).not.toMatch(
      /sujeita à revisão do escritório|confira os alertas|Alerta de confirmação/,
    );
    expect(textos.join(" ")).toContain("Tabela de Honorários da OAB/PB");
    expect(textos.join(" ")).toMatch(
      /percentual adotado neste orçamento, de 20% sobre R\$ 10\.000,00/,
    );
    expect(textos.join(" ")).toContain("Condições do orçamento");
    expect(textos.join(" ")).not.toMatch(
      /Base econômica|Percentual contratual|Piso de referência|Memória de cálculo|IPCA/,
    );
    expect(textos.filter((texto) => /2\.000,00/.test(texto))).toHaveLength(1);
    expect((await m.PDFDocument.load(cliente)).getPageCount()).toBe(1);

    const servico = SERVICOS_OAB.find((s) => !s.especial && s.percentualMinimo === 20)!;
    const entrada = { ...modelo.entrada, servicoId: servico.id, base: "10.000,00" };
    textos.length = 0;
    await montarOrcamentoPdf(
      { ...modelo, servico, entrada, resultado: calcularOrcamento(entrada) },
      comCaptura,
    );
    expect(textos.join(" ")).toContain("Percentual mínimo aplicado à base");
    expect(textos.join(" ")).toContain("Base econômica: R$ 10.000,00");
    expect(textos.join(" ")).not.toMatch(/Percentual contratual pretendido/i);

    const interdito = SERVICOS_OAB.find((s) => s.servico === "Interdito proibitório")!;
    const valorTabela = {
      ...modelo.entrada,
      servicoId: interdito.id,
      base: "50000",
      ano: "2026" as const,
      valorHora: "580,20",
    };
    for (const [ajustes, explicacao] of [
      [{ percentual: "15" }, /percentual mínimo de 15% aplicado sobre R\$ 50\.000,00/],
      [{ base: "20000" }, /mínimo fixo da tabela, atualizado pelo IPCA para 2026/],
      [{ horas: "20" }, /calculado com base no trabalho estimado/],
    ] as const) {
      textos.length = 0;
      const entradaCliente = { ...valorTabela, ...ajustes };
      await montarOrcamentoPdf(
        {
          ...modelo,
          destino: "cliente",
          servico: interdito,
          entrada: entradaCliente,
          resultado: calcularOrcamento(entradaCliente),
        },
        comCaptura,
      );
      expect(textos.join(" ")).toMatch(explicacao);
      expect(textos.join(" ")).toContain("Tabela de Honorários da OAB/PB");
    }
  });
  it("pagina descrições longas e fontes sem truncar o documento", async () => {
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
