import { describe, expect, it } from "vitest";
import {
  lerCentavos,
  gerarParcelas,
  moeda,
  saldoAberto,
  resumoFinanceiro,
  dadosGraficos,
  celulaCSV,
  type Lancamento,
  type Parcela,
} from "./financeiro";
function grupo(
  origem: Lancamento["origem"],
  natureza: Lancamento["natureza"],
  area = "Criminal",
): Lancamento {
  return {
    id: "grupo",
    descricao: "Teste",
    origem,
    natureza,
    tipo_honorario: origem === "honorarios" ? "contratual" : null,
    cliente_id: "cliente",
    processo_id: "processo",
    responsavel_id: null,
    valor_centavos: 100000,
    data_lancamento: "2026-11-01",
    observacoes: null,
    numero_parcelas: 1,
    requisicao: {},
    created_by: null,
    created_at: "",
    updated_by: null,
    updated_at: "",
    clientes: { nome: "Cliente fictício" },
    processos: {
      id: "processo",
      titulo: "Processo fictício",
      numero: null,
      area,
      arquivado: false,
      status: "em_andamento",
    },
    profiles: null,
    fin_parcelas: [],
  };
}
function parcela(valor = 100000, recebido = 40000): Parcela {
  return {
    id: "parcela",
    lancamento_id: "grupo",
    numero: 1,
    valor_centavos: valor,
    vencimento: "2026-11-02",
    cancelado_em: null,
    cancelado_por: null,
    motivo_cancelamento: null,
    updated_by: null,
    updated_at: "",
    fin_movimentos: recebido
      ? [
          {
            id: "pagamento",
            parcela_id: "parcela",
            valor_centavos: recebido,
            data_efetiva: "2026-11-03",
            observacoes: null,
            estornado_em: null,
            estornado_por: null,
            motivo_estorno: null,
            created_by: null,
            created_at: "",
          },
        ]
      : [],
  };
}
const periodo = { inicio: "2026-11-01", fim: "2026-11-30" };
describe("Financeiro em centavos", () => {
  it("interpreta reais brasileiros e rejeita valores negativos, ambíguos ou excessivos", () => {
    expect(lerCentavos("1.234,56")).toBe(123456);
    expect(lerCentavos("0,01")).toBe(1);
    expect(lerCentavos("1000")).toBe(100000);
    for (const v of ["0", "-10,00", "12.50", "1,234", "NaN", "Infinity", "10000000001,00"])
      expect(lerCentavos(v)).toBeNull();
  });
  it("divide em parcelas sem perder centavos e mantém o dia original após fevereiro", () => {
    const p = gerarParcelas(10000, 3, "2027-01-31");
    expect(p.map((v) => v.valor_centavos)).toEqual([3334, 3333, 3333]);
    expect(p.map((v) => v.vencimento)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(gerarParcelas(1, 2, "2027-01-01")).toEqual([]);
  });
  it("pagamento parcial deixa saldo e não trata previsto como dinheiro recebido", () => {
    const l = grupo("honorarios", "receber");
    l.fin_parcelas = [parcela()];
    const r = resumoFinanceiro([l], periodo, "2026-11-03");
    expect(r.recebido).toBe(40000);
    expect(r.aReceber).toBe(60000);
    expect(r.vencido).toBe(60000);
  });
  it("separa caixa por data efetiva, exclui terceiros e retira estornos", () => {
    const honor = grupo("honorarios", "receber"),
      desp = grupo("despesa", "pagar"),
      terceiro = grupo("terceiros", "receber");
    honor.fin_parcelas = [parcela(100000, 40000)];
    desp.fin_parcelas = [parcela(50000, 10000)];
    terceiro.fin_parcelas = [parcela(200000, 200000)];
    let r = resumoFinanceiro([honor, desp, terceiro], periodo, "2026-11-03");
    expect(r.resultado).toBe(30000);
    expect(r.terceirosSaldo).toBe(200000);
    expect(r.aPagar).toBe(40000);
    honor.fin_parcelas[0]!.fin_movimentos[0]!.estornado_em = "2026-11-04";
    r = resumoFinanceiro([honor, desp, terceiro], periodo, "2026-11-03");
    expect(r.recebido).toBe(0);
    expect(r.aReceber).toBe(100000);
    expect(
      resumoFinanceiro([desp], { inicio: "2026-10-01", fim: "2026-10-31" }, "2026-11-03").despesas,
    ).toBe(0);
  });
  it("cancelar saldo preserva recebido e retira somente a parte que faltava", () => {
    const l = grupo("honorarios", "receber");
    const p = parcela();
    p.cancelado_em = "2026-11-04";
    l.fin_parcelas = [p];
    expect(saldoAberto(p)).toBe(0);
    const r = resumoFinanceiro([l], periodo, "2026-11-04");
    expect(r.honorariosRecebidos).toBe(40000);
    expect(r.cancelado).toBe(60000);
    expect(r.aReceber).toBe(0);
  });
  it("gráficos agrupam recebido e saldo por área, incluindo honorários sem área", () => {
    const criminal = grupo("honorarios", "receber", "Criminal"),
      familia = grupo("honorarios", "receber", "Família"),
      sem = grupo("honorarios", "receber");
    criminal.fin_parcelas = [parcela()];
    familia.fin_parcelas = [parcela(1000, 0)];
    sem.processos = null;
    sem.fin_parcelas = [parcela(2000, 1000)];
    const g = dadosGraficos([criminal, familia, sem], periodo, "2026-11-03");
    expect(g.areas.find((a) => a.nome === "Criminal")).toEqual({
      nome: "Criminal",
      recebido: 40000,
      aReceber: 60000,
    });
    expect(g.areas.find((a) => a.nome === "Família")?.aReceber).toBe(1000);
    expect(g.areas.find((a) => a.nome === "Sem área vinculada")?.recebido).toBe(1000);
  });
  it("CSV escapa fórmulas e aspas em nomes de clientes", () => {
    expect(celulaCSV('=HYPERLINK("https://example.test")')).toMatch(/^"'/);
    expect(celulaCSV('Nome "Teste"')).toBe('"Nome ""Teste"""');
  });
});
