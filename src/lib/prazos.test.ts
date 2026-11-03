import { describe, expect, it } from "vitest";
import {
  relogioSP,
  somarDias,
  prazoVencido,
  resumoPrazos,
  formPrazo,
  validarPrazo,
  lembreteAtivo,
  type Prazo,
} from "./prazos";
const prazo = (extra: Partial<Prazo> = {}): Prazo => ({
  id: "prazo",
  titulo: "Entrega fictícia",
  descricao: null,
  tipo: "prazo",
  processo_id: "processo",
  responsavel_id: null,
  data_vencimento: "2026-11-03",
  hora_vencimento: null,
  prioridade: "normal",
  status: "pendente",
  lembrete_dias: 3,
  concluido_em: null,
  concluido_por: null,
  created_by: null,
  created_at: "",
  updated_by: null,
  updated_at: "",
  processos: null,
  profiles: null,
  ...extra,
});
describe("Prazos em America/Sao_Paulo", () => {
  it("não troca o dia para UTC perto da meia-noite", () => {
    expect(relogioSP(new Date("2026-11-04T02:30:00Z"))).toEqual({
      dia: "2026-11-03",
      hora: "23:30:00",
    });
    expect(relogioSP(new Date("2026-11-04T03:00:00Z"))).toEqual({
      dia: "2026-11-04",
      hora: "00:00:00",
    });
  });
  it("prazo sem horário vence só após acabar o dia; com horário, vence após o limite", () => {
    expect(prazoVencido(prazo(), { dia: "2026-11-03", hora: "23:59:59" })).toBe(false);
    expect(prazoVencido(prazo(), { dia: "2026-11-04", hora: "00:00:00" })).toBe(true);
    expect(
      prazoVencido(prazo({ hora_vencimento: "10:00:00" }), { dia: "2026-11-03", hora: "10:00:00" }),
    ).toBe(false);
    expect(
      prazoVencido(prazo({ hora_vencimento: "10:00" }), { dia: "2026-11-03", hora: "10:00:01" }),
    ).toBe(true);
    expect(
      prazoVencido(prazo({ status: "concluido" }), { dia: "2026-11-04", hora: "10:00:00" }),
    ).toBe(false);
  });
  it("distingue hoje, vencidos e sete dias seguintes; ignora cancelados/concluídos", () => {
    const dados = [
      prazo({ id: "atraso", data_vencimento: "2026-11-02" }),
      prazo(),
      prazo({ id: "amanha", data_vencimento: "2026-11-04" }),
      prazo({ id: "limite", data_vencimento: "2026-11-10" }),
      prazo({ id: "depois", data_vencimento: "2026-11-11" }),
      prazo({ id: "feito", status: "concluido" }),
      prazo({ id: "cancelado", status: "cancelado" }),
    ];
    const r = resumoPrazos(dados, { dia: "2026-11-03", hora: "12:00:00" });
    expect(r.abertos).toHaveLength(5);
    expect(r.vencidos).toHaveLength(1);
    expect(r.hoje).toHaveLength(1);
    expect(r.proximos.map((p) => p.id)).toEqual(["amanha", "limite"]);
  });
  it("mantém pendências de processo arquivado", () => {
    const p = prazo({
      processos: {
        id: "processo",
        numero: null,
        titulo: "Arquivado",
        arquivado: true,
        status: "encerrado",
      },
    });
    expect(resumoPrazos([p], { dia: "2026-11-04", hora: "00:00:00" }).vencidos).toHaveLength(1);
  });
  it("lembra a partir da antecedência escolhida e atravessa meses e anos", () => {
    expect(somarDias("2026-12-31", 7)).toBe("2027-01-07");
    expect(somarDias("2028-02-28", 1)).toBe("2028-02-29");
    expect(lembreteAtivo(prazo(), { dia: "2026-10-30", hora: "12:00:00" })).toBe(false);
    expect(lembreteAtivo(prazo(), { dia: "2026-10-31", hora: "12:00:00" })).toBe(true);
    expect(
      lembreteAtivo(prazo({ status: "cancelado" }), { dia: "2026-11-03", hora: "12:00:00" }),
    ).toBe(false);
  });
  it("exige processo para prazo, permite tarefa sem processo e rejeita datas impossíveis", () => {
    const v = { ...formPrazo(), titulo: "Teste", data_vencimento: "2026-11-03" };
    expect(validarPrazo(v)).toContain("processo");
    expect(validarPrazo({ ...v, tipo: "tarefa" })).toBeNull();
    expect(validarPrazo({ ...v, tipo: "tarefa", data_vencimento: "2026-02-30" })).toContain("data");
  });
});
