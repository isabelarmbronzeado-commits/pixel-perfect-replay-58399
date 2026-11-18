import { describe, expect, it } from "vitest";
import {
  contarNaoLidas,
  notificacoesVisiveis,
  SOME_APOS_LIDA_MS,
  textoNotificacao,
  type Notificacao,
} from "./notificacoes";

const n = (id: string, extra: Partial<Notificacao> = {}): Notificacao => ({
  id,
  processo_id: "p1",
  compromisso_id: null as unknown as string,
  evento_google_id: null as unknown as string,
  autor_nome: "Alexandre Gomes",
  titulo: "Ação de família",
  criada_em: "2026-11-15T12:00:00Z",
  lida_em: null as unknown as string,
  nao_lidas: 1,
  tipo: "adicao",
  inicio: null as unknown as string,
  dia_inteiro: false,
  ...extra,
});

describe("notificações do sininho", () => {
  it("mostra as não lidas e esconde as lidas antigas", () => {
    const lista = [n("a"), n("b", { lida_em: "2026-11-14T12:00:00Z" })];
    expect(notificacoesVisiveis(lista, {}, 0).map((x) => x.id)).toEqual(["a"]);
  });

  it("a notificação marcada como lida some depois de alguns segundos", () => {
    const lista = [n("a", { lida_em: "2026-11-15T12:00:00Z" })];
    expect(notificacoesVisiveis(lista, { a: 1000 }, 1000 + SOME_APOS_LIDA_MS - 1)).toHaveLength(1);
    expect(notificacoesVisiveis(lista, { a: 1000 }, 1000 + SOME_APOS_LIDA_MS)).toHaveLength(0);
  });

  it("conta só as não lidas", () => {
    expect(contarNaoLidas([n("a"), n("b", { lida_em: "2026-11-15T12:00:00Z" })])).toBe(1);
  });

  it("descreve processo e compromisso", () => {
    expect(textoNotificacao(n("a"))).toBe("Alexandre Gomes adicionou você ao processo “Ação de família”");
    expect(
      textoNotificacao(n("b", { processo_id: null as unknown as string, compromisso_id: "c1", titulo: "Audiência" })),
    ).toBe("Alexandre Gomes adicionou você ao compromisso “Audiência”");
  });

  it("lembrete de compromisso aparece no sininho com o horário de São Paulo", () => {
    const l = n("l", {
      processo_id: null as unknown as string,
      compromisso_id: "c1",
      tipo: "lembrete",
      titulo: "Audiência TRT",
      inicio: "2026-11-16T17:00:00Z",
    });
    expect(textoNotificacao(l)).toBe("Lembrete: “Audiência TRT” começa às 14:00");
    expect(textoNotificacao({ ...l, dia_inteiro: true })).toBe(
      "Lembrete: “Audiência TRT” é hoje (dia inteiro)",
    );
  });
});
