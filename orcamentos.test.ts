import { describe, it, expect } from "vitest";
import {
  calcularOrcamento,
  calcularSucumbencia,
  atualizarPiso,
  decimal100,
  SERVICOS_OAB,
  type EntradaOrcamento,
} from "./orcamentos";
const consulta = SERVICOS_OAB.find((s) => s.servico === "Com orientação verbal")!;
const entrada = (extra: Partial<EntradaOrcamento> = {}): EntradaOrcamento => ({
  servicoId: consulta.id,
  ano: "2024",
  horas: "1",
  valorHora: "530,85",
  complexidade: "1",
  base: "",
  percentual: "0",
  pisoManual: "",
  conferido: false,
  quotaLitis: false,
  ...extra,
});
describe("Orçamentos e tabela OAB/PB", () => {
  it("ignora a base antiga quando não há percentual nem quota litis", () => {
    const a = calcularOrcamento(entrada());
    expect(calcularOrcamento(entrada({ base: "100,00" }))).toEqual(a);
    expect(calcularOrcamento(entrada({ base: "texto antigo inválido" }))).toEqual(a);
    expect(() =>
      calcularOrcamento(entrada({ base: "texto inválido", percentual: "10" })),
    ).toThrow();
  });
  it("mantém a fonte e os valores originais identificáveis", () => {
    expect(consulta).toMatchObject({ minimoCentavos: 53085, pagina: 5, especial: false });
    expect(new Set(SERVICOS_OAB.map((s) => s.area)).size).toBe(25);
    expect(new Set(SERVICOS_OAB.map((s) => s.id)).size).toBe(SERVICOS_OAB.length);
    expect(SERVICOS_OAB.every((s) => s.pagina >= 5 && s.pagina <= 41)).toBe(true);
    expect(
      SERVICOS_OAB.every(
        (s) => s.especial || s.minimoCentavos !== null || s.percentualMinimo !== null,
      ),
    ).toBe(true);
  });
  it("recompõe o IPCA anual em centavos, sem alterar os percentuais", () => {
    expect(atualizarPiso(100000, "2024")).toBe(100000);
    expect(atualizarPiso(100000, "2025")).toBe(104830);
    expect(atualizarPiso(100000, "2026")).toBe(109296);
    const r = calcularOrcamento(entrada({ ano: "2026", valorHora: "1,00" }));
    expect(r.pisoFixo).toBe(atualizarPiso(53085, "2026"));
    expect(r.sugerido).toBe(r.pisoFixo);
  });
  it("considera o piso sem somá-lo ao trabalho e ao percentual", () => {
    const r = calcularOrcamento(
      entrada({
        horas: "5",
        valorHora: "200,00",
        complexidade: "1,5",
        base: "10.000,00",
        percentual: "20",
      }),
    );
    expect(r.trabalho).toBe(150000);
    expect(r.percentual).toBe(200000);
    expect(r.sugerido).toBe(200000);
  });
  it("considera o maior entre piso fixo e percentual mínimo sobre a base", () => {
    const s = SERVICOS_OAB.find((s) => !s.especial && s.percentualMinimo === 20)!;
    const r = calcularOrcamento(
      entrada({ servicoId: s.id, valorHora: "1,00", base: "1.000.000,00", conferido: true }),
    );
    expect(r.pisoPercentual).toBe(20000000);
    expect(r.piso).toBe(Math.max(s.minimoCentavos ?? 0, 20000000));
    expect(r.sugerido).toBe(r.piso);
    expect(() => calcularOrcamento(entrada({ servicoId: s.id, conferido: true }))).toThrow(
      /base econômica/,
    );
    expect(() => calcularOrcamento(entrada({ servicoId: s.id, base: "1000,00" }))).toThrow(
      /Conferi|Confira/,
    );
  });
  it("exige o piso completo dos itens com condições específicas", () => {
    const s = SERVICOS_OAB.find(
      (s) => s.especial && s.minimoCentavos === null && s.percentualMinimo === null,
    )!;
    expect(() => calcularOrcamento(entrada({ servicoId: s.id, conferido: true }))).toThrow(
      /maior que zero/,
    );
    const r = calcularOrcamento(
      entrada({ servicoId: s.id, conferido: true, pisoManual: "1.000,00" }),
    );
    expect(r).toMatchObject({ piso: 100000, sugerido: 100000, manual: true });
  });
  it("não aceita piso manual inferior aos componentes identificados", () => {
    const s = SERVICOS_OAB.find((s) => s.especial && s.minimoCentavos && s.percentualMinimo)!;
    expect(() =>
      calcularOrcamento(
        entrada({ servicoId: s.id, conferido: true, base: "1000,00", pisoManual: "1,00" }),
      ),
    ).toThrow(/inferior/);
  });
  it("arredonda horas fracionárias e percentuais no centavo", () => {
    expect(decimal100("1,25", 10)).toBe(125);
    expect(decimal100("1,234", 10)).toBeNull();
    expect(
      calcularOrcamento(entrada({ horas: "1,25", valorHora: "1000,00", complexidade: "1,25" }))
        .trabalho,
    ).toBe(156250);
    expect(calcularSucumbencia("1.234,56", "12,5")).toBe(15432);
  });
  it("sinaliza conflito com limites sem vender o resultado como proposta validada", () => {
    const r = calcularOrcamento(entrada({ base: "1.000,00", percentual: "80", quotaLitis: true }));
    expect(r.alertas.join(" ")).toContain("30%");
    expect(r.alertas.join(" ")).toContain("art. 5º");
  });
  it("recusa negativos, percentuais inválidos, zeros e estouro de valor", () => {
    for (const extra of [
      { horas: "0" },
      { valorHora: "-1" },
      { percentual: "101" },
      { complexidade: "0,5" },
      { servicoId: "inexistente" },
    ])
      expect(() => calcularOrcamento(entrada(extra))).toThrow();
    expect(() =>
      calcularOrcamento(
        entrada({ horas: "100000", valorHora: "10000000000,00", complexidade: "10" }),
      ),
    ).toThrow(/excedeu/);
    for (const [base, pct] of [
      ["0", "10"],
      ["-500", "10"],
      ["500", "0"],
      ["500", "101"],
    ])
      expect(() => calcularSucumbencia(base!, pct!)).toThrow();
  });
  it("sucumbência é percentual sobre a base, sem descontar do crédito do cliente", () => {
    expect(calcularSucumbencia("50.000,00", "10")).toBe(500000);
  });
});
