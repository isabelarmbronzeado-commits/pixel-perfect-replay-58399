import { describe, it, expect, vi } from "vitest";
import { carregarAgendaJuridica } from "./google-calendar.server";
import { periodoGoogleSchema, normalizarEventoGoogle, eventoGoogleNoDia } from "./google-calendar";
import { OFFICE_CALENDAR_ID } from "./google-calendar-config";
const periodo = { inicio: "2026-11-01", fim: "2026-12-01" };
const event = {
  id: "evento-google",
  summary: "Audiência de teste",
  start: { dateTime: "2026-11-03T14:00:00Z" },
  end: { dateTime: "2026-11-03T15:00:00Z" },
  htmlLink: "https://calendar.google.com/calendar/event?eid=teste",
};
const pagina = (items: unknown[], extra = {}) =>
  new Response(JSON.stringify({ kind: "calendar#events", items, ...extra }), { status: 200 });
function deps(fetcher = vi.fn().mockResolvedValue(pagina([event]))) {
  return {
    verificarMembro: vi.fn().mockResolvedValue(true),
    env: {
      LOVABLE_API_KEY: "chave-projeto-ficticia",
      GOOGLE_CALENDAR_API_KEY: "chave-conexao-ficticia",
    },
    fetcher,
  };
}
describe("Consulta protegida da Agenda Jurídica", () => {
  it("aceita lista com items sem metadado kind e horário com fuso explícito", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              ...event,
              start: { dateTime: "2026-11-03T14:00:00", timeZone: "America/Sao_Paulo" },
              end: { dateTime: "2026-11-03T15:00:00", timeZone: "America/Sao_Paulo" },
            },
          ],
        }),
      ),
    );
    expect(await carregarAgendaJuridica(periodo, deps(f))).toMatchObject({
      ok: true,
      eventos: [{ inicio_hora: "14:00:00", fim_hora: "15:00:00" }],
    });
  });
  it("identifica a etapa da falha sem retornar corpo nem detalhes privados", async () => {
    const casos = [
      {
        fetcher: vi.fn().mockRejectedValue(new Error("segredo fictício")),
        codigo: "FALHA_COMUNICACAO",
      },
      {
        fetcher: vi.fn().mockResolvedValue(new Response("<html>segredo fictício</html>")),
        codigo: "RESPOSTA_NAO_JSON",
      },
      {
        fetcher: vi.fn().mockResolvedValue(pagina([{ ...event, start: { dateTime: "inválido" } }])),
        codigo: "EVENTO_INCOMPATIVEL",
      },
    ];
    for (const c of casos) {
      const r = await carregarAgendaJuridica(periodo, deps(c.fetcher));
      expect(r).toMatchObject({ ok: false, codigo: c.codigo });
      expect(JSON.stringify(r)).not.toContain("segredo");
    }
  });

  it("recusa contas inativas e configurações incompletas antes de chamar o gateway", async () => {
    const d = deps();
    d.verificarMembro.mockResolvedValue(false);
    expect(await carregarAgendaJuridica(periodo, d)).toMatchObject({
      ok: false,
      codigo: "ACESSO_NEGADO",
    });
    expect(d.fetcher).not.toHaveBeenCalled();
    d.verificarMembro.mockResolvedValue(true);
    expect(await carregarAgendaJuridica(periodo, { ...d, env: {} })).toMatchObject({
      ok: false,
      codigo: "CONFIGURACAO_PENDENTE",
    });
    expect(d.fetcher).not.toHaveBeenCalled();
  });
  it("fixa o calendário no servidor, permite somente GET e usa os limites do fuso de São Paulo", async () => {
    const d = deps();
    const r = await carregarAgendaJuridica(periodo, d);
    expect(r).toMatchObject({
      ok: true,
      eventos: [{ titulo: "Audiência de teste", inicio_hora: "11:00:00" }],
    });
    const [url, init] = d.fetcher.mock.calls[0]!;
    expect((url as URL).pathname).toBe(
      `/google_calendar/calendar/v3/calendars/${encodeURIComponent(OFFICE_CALENDAR_ID)}/events`,
    );
    expect((url as URL).searchParams.get("timeMin")).toBe("2026-11-01T03:00:00.000Z");
    expect(init).toMatchObject({
      method: "GET",
      redirect: "manual",
      headers: { "X-Connection-Api-Key": "chave-conexao-ficticia" },
    });
    expect(init).not.toHaveProperty("cache");
    expect(periodoGoogleSchema.safeParse({ ...periodo, calendarId: "primary" }).success).toBe(
      false,
    );
    expect(periodoGoogleSchema.safeParse({ ...periodo, fim: "2027-12-01" }).success).toBe(false);
  });
  it("consulta todas as páginas mesmo após uma página vazia e evita eventos repetidos", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(pagina([], { nextPageToken: "p2" }))
      .mockResolvedValueOnce(pagina([event, event]));
    const r = await carregarAgendaJuridica(periodo, deps(f));
    expect(f).toHaveBeenCalledTimes(2);
    expect(r.ok && r.eventos).toHaveLength(1);
    expect((f.mock.calls[1]![0] as URL).searchParams.get("pageToken")).toBe("p2");
  });
  it("não devolve lista parcial quando uma página falha ou repete o token", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(pagina([event], { nextPageToken: "p2" }))
      .mockResolvedValueOnce(new Response("segredo fictício", { status: 403 }));
    const r = await carregarAgendaJuridica(periodo, deps(f));
    expect(r).toMatchObject({ ok: false, codigo: "CONEXAO_SEM_ACESSO" });
    expect(JSON.stringify(r)).not.toContain("segredo");
    const repeated = vi
      .fn()
      .mockImplementation(async () => pagina([event], { nextPageToken: "repetido" }));
    expect(await carregarAgendaJuridica(periodo, deps(repeated))).toMatchObject({
      ok: false,
      codigo: "RESPOSTA_INCOMPLETA",
    });
  });
  it("distingue calendário vazio de retorno inválido", async () => {
    expect(
      await carregarAgendaJuridica(periodo, deps(vi.fn().mockResolvedValue(pagina([])))),
    ).toMatchObject({ ok: true, eventos: [] });
    expect(
      await carregarAgendaJuridica(
        periodo,
        deps(vi.fn().mockResolvedValue(new Response(JSON.stringify({ unexpected: [] })))),
      ),
    ).toMatchObject({ ok: false, codigo: "FORMATO_RESPOSTA" });
  });
  it("trata final exclusivo de dia inteiro, horários entre dias e cancelamentos", () => {
    const inteiro = normalizarEventoGoogle({
      id: "inteiro",
      start: { date: "2026-11-03" },
      end: { date: "2026-11-05" },
    })!;
    expect(inteiro.fim_data).toBe("2026-11-04");
    expect(eventoGoogleNoDia(inteiro, "2026-11-05")).toBe(false);
    const virada = normalizarEventoGoogle({
      ...event,
      start: { dateTime: "2026-11-03T23:00:00-03:00" },
      end: { dateTime: "2026-11-04T00:00:00-03:00" },
    })!;
    expect(eventoGoogleNoDia(virada, "2026-11-04")).toBe(false);
    expect(normalizarEventoGoogle({ id: "cancelado", status: "cancelled" })).toBeNull();
  });
  it("mantém descrições como texto e bloqueia links executáveis", () => {
    const r = normalizarEventoGoogle({
      ...event,
      description: "<b>Documentos</b><br>Conferir",
      htmlLink: "javascript:alert(1)",
      hangoutLink: "javascript:alert(1)",
    })!;
    expect(r.descricao).toBe("Documentos\nConferir");
    expect(r.link).toBeNull();
    expect(r.reuniao).toBeNull();
  });
});
