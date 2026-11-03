import { describe, it, expect } from "vitest";
import {
  semanaAgenda,
  gradeMesAgenda,
  mudarMesAgenda,
  ocorreNoDia,
  formCompromisso,
  validarCompromisso,
  linkSeguro,
  instanteSP,
  lembreteCompromisso,
  type Compromisso,
} from "./agenda";
const evento = (v: Partial<Compromisso> = {}): Compromisso => ({
  id: "evento",
  titulo: "Audiência",
  tipo: "audiencia",
  descricao: null,
  inicio_data: "2026-11-03",
  inicio_hora: "09:00:00",
  fim_data: "2026-11-03",
  fim_hora: "10:00:00",
  dia_inteiro: false,
  local: null,
  link: null,
  processo_id: null,
  cliente_id: null,
  responsavel_id: null,
  prazo_id: null,
  status: "agendado",
  lembrete_minutos: 30,
  created_by: null,
  created_at: "",
  updated_by: null,
  updated_at: "",
  clientes: null,
  processos: null,
  profiles: null,
  ...v,
});
describe("Agenda: calendário, intervalos e lembretes", () => {
  it("inicia semanas na segunda e atravessa mês e ano", () => {
    expect(semanaAgenda("2027-01-03")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    const mes = gradeMesAgenda("2026-11-15");
    expect(mes).toHaveLength(42);
    expect(mes[0]).toBe("2026-10-26");
    expect(mes[41]).toBe("2026-12-06");
  });
  it("limita o dia ao mudar para meses curtos e anos bissextos", () => {
    expect(mudarMesAgenda("2026-01-31", 1)).toBe("2026-02-28");
    expect(mudarMesAgenda("2028-01-31", 1)).toBe("2028-02-29");
    expect(mudarMesAgenda("2026-12-31", 1)).toBe("2027-01-31");
  });
  it("preserva eventos com vários dias e exclui o término exato à meia-noite", () => {
    const c = evento({ fim_data: "2026-11-05", fim_hora: "00:00:00" });
    expect(ocorreNoDia(c, "2026-11-04")).toBe(true);
    expect(ocorreNoDia(c, "2026-11-05")).toBe(false);
    expect(
      ocorreNoDia({ ...c, dia_inteiro: true, inicio_hora: null, fim_hora: null }, "2026-11-05"),
    ).toBe(true);
    expect(ocorreNoDia(c, "2026-11-02")).toBe(false);
  });
  it("valida datas reais, término posterior e URLs seguras", () => {
    const f = { ...formCompromisso(undefined, "2026-11-03"), titulo: "Reunião" };
    expect(validarCompromisso(f)).toBeNull();
    expect(validarCompromisso({ ...f, fim_hora: "08:00" })).toMatch(/posterior/);
    expect(validarCompromisso({ ...f, inicio_data: "2026-02-30" })).toMatch(/válidas/);
    expect(validarCompromisso({ ...f, link: "javascript:alert(1)" })).toMatch(/link/);
    expect(linkSeguro("data:text/html,test")).toBeNull();
    expect(linkSeguro("https://meet.google.com/abc-defg-hij")).toBe(
      "https://meet.google.com/abc-defg-hij",
    );
    expect(
      validarCompromisso({ ...f, dia_inteiro: true, inicio_hora: "", fim_hora: "" }),
    ).toBeNull();
  });
  it("usa o fuso de São Paulo e não mantém lembrete de evento cancelado ou passado", () => {
    expect(new Date(instanteSP("2026-11-03", "09:00")).toISOString()).toBe(
      "2026-11-03T12:00:00.000Z",
    );
    const c = evento();
    expect(lembreteCompromisso(c, { dia: "2026-11-03", hora: "08:29:00" })).toBe(false);
    expect(lembreteCompromisso(c, { dia: "2026-11-03", hora: "08:30:00" })).toBe(true);
    expect(lembreteCompromisso(c, { dia: "2026-11-03", hora: "09:00:01" })).toBe(false);
    expect(
      lembreteCompromisso({ ...c, status: "cancelado" }, { dia: "2026-11-03", hora: "08:30:00" }),
    ).toBe(false);
    expect(
      lembreteCompromisso(
        { ...c, dia_inteiro: true, lembrete_minutos: 1440 },
        { dia: "2026-11-02", hora: "12:00:00" },
      ),
    ).toBe(true);
  });
});
