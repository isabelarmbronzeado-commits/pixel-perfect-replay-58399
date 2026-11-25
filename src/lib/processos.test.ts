import { describe, expect, it } from "vitest";
import {
  brlParaNumero,
  estaArquivado,
  filtrarProcessos,
  filtrosVazios,
  formularioProcesso,
  validarProcesso,
  type Processo,
} from "./processos";
const processo = (id: string, extra: Partial<Processo> = {}): Processo => ({
  id,
  titulo: "Ação de família",
  numero: null,
  area: "Família",
  tribunal: "TJPB",
  vara: null,
  status: "em_andamento",
  arquivado: false,
  parte_contraria: "José",
  responsavel_id: "advogada",
  observacoes: null,
  data_distribuicao: null,
  valor_causa: null,
  created_at: "2026-11-03",
  updated_at: "2026-11-03",
  created_by: null,
  profiles: { nome_completo: "Advogada", email: "teste@example.com" },
  processo_clientes: [{ cliente_id: "cliente", clientes: { nome: "Márcia" } }],
  ...extra,
});
describe("Listagens do escritório", () => {
  it("mantém concluídos e encerrados fora dos ativos mesmo com flag antiga inconsistente", () => {
    const dados = [
      processo("ativo"),
      processo("fim", { status: "concluido" }),
      processo("encerrado", { status: "encerrado" }),
      processo("flag", { arquivado: true }),
    ];
    expect(filtrarProcessos(dados, filtrosVazios, false).map((p) => p.id)).toEqual(["ativo"]);
    expect(filtrarProcessos(dados, filtrosVazios, true)).toHaveLength(3);
    expect(estaArquivado(processo("reaberto"))).toBe(false);
  });
  it("encontra clientes sem exigir acentos e combina filtros", () => {
    const dados = [processo("a"), processo("b", { area: "Criminal" })];
    expect(
      filtrarProcessos(
        dados,
        {
          ...filtrosVazios,
          busca: "marcia",
          cliente: "cliente",
          area: "Família",
          responsavel: "advogada",
        },
        false,
      ).map((p) => p.id),
    ).toEqual(["a"]);
    expect(filtrarProcessos(dados, { ...filtrosVazios, cliente: "outro" }, false)).toEqual([]);
  });
  it("preserva zero monetário e clientes ao editar, exige vínculo e recusa valores inválidos", () => {
    const v = formularioProcesso(processo("a", { valor_causa: 0 }));
    expect(v.valor_causa).toBe("0,00");
    expect(v.clientes).toEqual(["cliente"]);
    expect(validarProcesso(v)).toBeNull();
    expect(validarProcesso({ ...v, clientes: [] })).toContain("cliente");
    for (const valor_causa of ["-1", "NaN", "Infinity", "1.000.000.000.000,00", "10.00.0"])
      expect(validarProcesso({ ...v, valor_causa })).toContain("valor");
  });
});

describe("valor da causa em formato brasileiro", () => {
  it("aceita 100.000,00 como cem mil reais", () => {
    expect(brlParaNumero("100.000,00")).toBe(100000);
    expect(brlParaNumero("1500,5")).toBe(1500.5);
  });
});
