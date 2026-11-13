import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { calcularOrcamento, SERVICOS_OAB } from "./orcamentos";
import { montarOrcamentoWord, type MotorZip } from "./orcamento-word";

export function motorWord() {
  const modulo = { exports: {} };
  new Function("exports", "module", readFileSync("public/vendor/jszip-3.10.1.min.js", "utf8"))(
    modulo.exports,
    modulo,
  );
  return modulo.exports as MotorZip & {
    loadAsync: (
      bytes: ArrayBuffer,
      opts: { checkCRC32: boolean },
    ) => Promise<{
      file: (caminho: string) => { async: (tipo: "string") => Promise<string> } | null;
    }>;
  };
}

export function exemploWord() {
  const servico = SERVICOS_OAB.find((s) => s.servico === "Interdito proibitório")!;
  const entrada = {
    servicoId: servico.id,
    ano: "2026" as const,
    horas: "1",
    valorHora: "580,20",
    complexidade: "1",
    base: "50.000,00",
    percentual: "",
    pisoManual: "",
    conferido: true,
    quotaLitis: false,
  };
  return {
    tipo: "contratual" as const,
    servico,
    entrada,
    resultado: calcularOrcamento(entrada),
    identificacao: {
      cliente: "Cliente & Associados",
      profissional: "Nome de exemplo",
      oab: "PB 000",
    },
    emitidoEm: new Date("2026-11-11T18:00:00Z"),
  };
}

describe("Orçamento editável no Word", () => {
  it("exporta um DOCX válido com texto de cliente, valor único e referência à OAB/PB", async () => {
    const zip = motorWord();
    const arquivo = await zip.loadAsync(await montarOrcamentoWord(exemploWord(), zip), {
      checkCRC32: true,
    });
    const conteudo = await arquivo.file("word/document.xml")!.async("string");
    const tipos = await arquivo.file("[Content_Types].xml")!.async("string");
    expect(tipos).toContain("wordprocessingml.document.main+xml");
    expect(conteudo).toContain("Cliente &amp; Associados");
    expect(conteudo).toContain("Interdito proibitório");
    expect(conteudo).toContain("Tabela de Honorários da OAB/PB");
    expect(conteudo).toMatch(/percentual mínimo de 15% aplicado sobre R\$\s50\.000,00/);
    expect(conteudo.match(/7\.500,00/g)).toHaveLength(1);
    expect(conteudo).not.toContain("Uso interno");
  });

  it("exporta a memória interna com os cálculos e sem o aviso de revisão", async () => {
    const zip = motorWord();
    const dados = exemploWord();
    dados.resultado.alertas.push("Alerta de confirmação de teste");
    const arquivo = await zip.loadAsync(
      await montarOrcamentoWord({ ...dados, destino: "interno" }, zip),
      { checkCRC32: true },
    );
    const conteudo = await arquivo.file("word/document.xml")!.async("string");
    expect(conteudo).toContain("Memória de cálculo");
    expect(conteudo).toContain("Uso interno do escritório");
    expect(conteudo).toContain("Percentual mínimo aplicado à base");
    expect(conteudo).toContain("Base econômica");
    expect(conteudo).toContain("Horas e complexidade");
    expect(conteudo).toContain("IPCA");
    expect(conteudo).toContain("Fontes normativas");
    expect(conteudo).not.toMatch(/Alerta de confirmação|Percentual contratual pretendido/);
  });

  it("inclui a faixa institucional, o logotipo e a hora de emissão do PDF", async () => {
    const zip = motorWord();
    const logo = readFileSync("public/images/bronzeado-logo-transparente.png");
    const arquivo = await zip.loadAsync(await montarOrcamentoWord(exemploWord(), zip, logo), {
      checkCRC32: true,
    });
    const conteudo = await arquivo.file("word/document.xml")!.async("string");
    const relacoes = await arquivo.file("word/_rels/document.xml.rels")!.async("string");
    expect(conteudo).toContain('w:fill="0F1F3B"');
    expect(conteudo).toContain(">Bronzeado</w:t>");
    expect(conteudo).toContain(">ADVOCACIA</w:t>");
    expect(conteudo).toContain('r:embed="rIdLogo"');
    expect(relacoes).toContain('Target="media/bronzeado-logo.png"');
    expect(arquivo.file("word/media/bronzeado-logo.png")).not.toBeNull();
    expect(conteudo).toContain("11/11/2026, 15:00 - Horário de São Paulo");
  });
});
