import { describe, it, expect, vi } from "vitest";
import { gravarAgendaUnificada } from "./agenda-unificada.server";
import { formCompromisso } from "./agenda";
import { pendentesNoPeriodo, salvarUnificadoSchema, type ClienteAgenda } from "./agenda-unificada";
import { normalizarEventoGoogle } from "./google-calendar";
import { OFFICE_CALENDAR_ID } from "./google-calendar-config";
const id = "10000000-0000-4000-8000-000000000001";
const gid = "hub" + id.replaceAll("-", "");
const op = "20000000-0000-4000-8000-000000000001";
const dados = { ...formCompromisso(undefined, "2026-11-03"), titulo: "Audiência fictícia" };
const remoto = {
  id: gid,
  etag: '"v1"',
  summary: dados.titulo,
  location: "",
  start: { dateTime: "2026-11-03T12:00:00Z" },
  end: { dateTime: "2026-11-03T13:00:00Z" },
};
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
function deps(etag: string | null = null) {
  const rpc = vi.fn().mockImplementation(async (nome: string) => ({
    data:
      nome === "is_active_member" || nome === "hub_google_permitido"
        ? true
        : nome === "agenda_google_preparar" || nome === "agenda_google_preparar_com_participantes"
          ? { compromisso: { id }, vinculo: { evento_id: gid, operacao_id: op, etag } }
          : true,
    error: null,
  }));
  return {
    banco: { rpc } as unknown as ClienteAgenda,
    rpc,
    userId: id,
    env: { LOVABLE_API_KEY: "ficticia", GOOGLE_CALENDAR_API_KEY: "ficticia" },
    fetcher: vi.fn().mockResolvedValue(json(remoto)),
  };
}
describe("Gravação protegida na agenda unificada", () => {
  it("chama o Google sem prender o fetch a outro objeto (o servidor publicado recusa)", async () => {
    const d = deps();
    d.fetcher = vi.fn(function (this: unknown) {
      if (this !== undefined) throw new TypeError("Illegal invocation");
      return Promise.resolve(json(remoto));
    });
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({ ok: true });
    expect(d.fetcher).toHaveBeenCalledTimes(1);
  });
  it("exclui no Google mesmo quando a versão do evento mudou desde o último envio", async () => {
    const d = deps('"antiga"');
    d.fetcher = vi
      .fn()
      .mockResolvedValueOnce(json(remoto))
      .mockResolvedValueOnce(json({ ...remoto, etag: '"v2"', status: "cancelled" }));
    expect(
      await gravarAgendaUnificada({ id, dados: { ...dados, status: "cancelado" } }, d),
    ).toMatchObject({ ok: true });
    const [, init] = d.fetcher.mock.calls[1]!;
    expect(init).toMatchObject({ method: "PATCH", headers: { "If-Match": '"v1"' } });
    expect(JSON.parse(init.body)).toEqual({ status: "cancelled" });
    expect(d.rpc).toHaveBeenLastCalledWith(
      "agenda_google_finalizar",
      expect.objectContaining({ p_estado: "cancelado" }),
    );
  });
  it("continua bloqueando edição quando a versão do evento mudou no Google", async () => {
    const d = deps('"antiga"');
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({
      codigo: "CONFLITO_GOOGLE",
    });
    expect(d.fetcher).toHaveBeenCalledTimes(1);
  });
  it("bloqueia outro perfil ativo antes de acessar o conector Google", async () => {
    const d = deps();
    d.rpc.mockImplementation(async (nome) => ({ data: nome === "is_active_member", error: null }));
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({
      codigo: "ACESSO_NEGADO",
    });
    expect(d.fetcher).not.toHaveBeenCalled();
    expect(d.rpc).not.toHaveBeenCalledWith("agenda_google_preparar", expect.anything());
  });
  it("cria somente no calendário oficial com ID estável e opções aceitas pelo Worker", async () => {
    const d = deps();
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({
      ok: true,
      googleId: gid,
    });
    const [url, init] = d.fetcher.mock.calls[0]!;
    expect(decodeURIComponent(String(url))).toContain(OFFICE_CALENDAR_ID);
    expect(String(url)).toContain("sendUpdates=none");
    expect(init).toMatchObject({ method: "POST", redirect: "manual" });
    expect(init).not.toHaveProperty("cache");
    expect(JSON.parse(init.body)).toMatchObject({
      id: gid,
      extendedProperties: { private: { bronzeado_hub_id: id } },
    });
    expect(JSON.parse(init.body)).not.toHaveProperty("attendees");
    expect(d.rpc).toHaveBeenLastCalledWith(
      "agenda_google_finalizar",
      expect.objectContaining({ p_estado: "sincronizado", p_etag: '"v1"' }),
    );
  });
  it("salva participantes no Hub sem enviar convidados ao Google", async () => {
    const d = deps();
    expect(await gravarAgendaUnificada({ id, dados, participantes: [op] }, d)).toMatchObject({
      ok: true,
    });
    expect(d.rpc).toHaveBeenCalledWith(
      "agenda_google_preparar_com_participantes",
      expect.objectContaining({ p_id: id, p_participantes: [op] }),
    );
    expect(JSON.parse(d.fetcher.mock.calls[0]![1].body)).not.toHaveProperty("attendees");
  });
  it("recusa conta inativa e escolha de outro calendário sem gravar", async () => {
    const d = deps();
    d.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({
      codigo: "ACESSO_NEGADO",
    });
    expect(d.fetcher).not.toHaveBeenCalled();
    expect(salvarUnificadoSchema.safeParse({ id, dados, calendario: "outro" }).success).toBe(false);
  });
  it("recupera criação com resposta perdida sem criar outra cópia nem sobrescrever o Google", async () => {
    const d = deps();
    d.fetcher.mockResolvedValueOnce(json({}, 409)).mockResolvedValueOnce(
      json({
        ...remoto,
        summary: "Alterado no Google",
        extendedProperties: { private: { bronzeado_hub_id: id } },
      }),
    );
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({ ok: true });
    expect(d.fetcher.mock.calls.map((c) => c[1].method)).toEqual(["POST", "GET"]);
    expect(d.rpc).toHaveBeenLastCalledWith(
      "agenda_google_finalizar",
      expect.objectContaining({
        p_evento: expect.objectContaining({ titulo: "Alterado no Google" }),
      }),
    );
  });
  it("não toma posse de ID pertencente a outro registro", async () => {
    const d = deps();
    d.fetcher.mockResolvedValueOnce(json({}, 409)).mockResolvedValueOnce(json(remoto));
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({ codigo: "ID_OCUPADO" });
  });
  it("envia apenas os campos alterados com If-Match, preservando convidados e descrição rica", async () => {
    const d = deps('"v1"');
    d.fetcher
      .mockResolvedValueOnce(
        json({
          ...remoto,
          description: "<b>Texto</b>",
          attendees: [{ email: "ficticio@example.test" }],
        }),
      )
      .mockResolvedValueOnce(
        json({ ...remoto, summary: "Título revisado", description: "<b>Texto</b>", etag: '"v2"' }),
      );
    expect(
      await gravarAgendaUnificada(
        {
          id,
          dados: { ...dados, titulo: "Título revisado", descricao: "Texto" },
          googleId: gid,
          etag: '"v1"',
        },
        d,
      ),
    ).toMatchObject({ ok: true });
    const init = d.fetcher.mock.calls[1]![1];
    expect(init.method).toBe("PATCH");
    expect(init.headers["If-Match"]).toBe('"v1"');
    expect(JSON.parse(init.body)).toEqual({ summary: "Título revisado" });
  });
  it("bloqueia edição após mudança externa e mantém possibilidade de tentar novamente", async () => {
    const d = deps('"antiga"');
    expect(
      await gravarAgendaUnificada({ id, dados, googleId: gid, etag: '"antiga"' }, d),
    ).toMatchObject({ codigo: "CONFLITO_GOOGLE" });
    expect(d.fetcher).toHaveBeenCalledTimes(1);
    expect(d.rpc).toHaveBeenLastCalledWith(
      "agenda_google_finalizar",
      expect.objectContaining({ p_estado: "erro" }),
    );
  });
  it("converte dia inteiro usando término exclusivo e limpa a representação anterior", async () => {
    const d = deps('"v1"');
    d.fetcher
      .mockResolvedValueOnce(json(remoto))
      .mockResolvedValueOnce(
        json({ ...remoto, start: { date: "2026-11-03" }, end: { date: "2026-11-05" } }),
      );
    expect(
      await gravarAgendaUnificada(
        {
          id,
          dados: { ...dados, dia_inteiro: true, fim_data: "2026-11-04" },
          googleId: gid,
          etag: '"v1"',
        },
        d,
      ),
    ).toMatchObject({ ok: true });
    expect(JSON.parse(d.fetcher.mock.calls[1]![1].body)).toMatchObject({
      start: { date: "2026-11-03", dateTime: null },
      end: { date: "2026-11-05", dateTime: null },
    });
  });
  it("cancela somente a ocorrência selecionada com atualização condicional", async () => {
    const d = deps('"v1"');
    d.fetcher
      .mockResolvedValueOnce(json({ ...remoto, recurringEventId: "serie" }))
      .mockResolvedValueOnce(json({ id: gid, etag: '"v2"', status: "cancelled" }));
    expect(
      await gravarAgendaUnificada(
        { id, dados: { ...dados, status: "cancelado" }, googleId: gid, etag: '"v1"' },
        d,
      ),
    ).toMatchObject({ ok: true });
    expect(String(d.fetcher.mock.calls[1]![0])).toContain(gid);
    expect(JSON.parse(d.fetcher.mock.calls[1]![1].body)).toEqual({ status: "cancelled" });
    expect(d.rpc).toHaveBeenLastCalledWith(
      "agenda_google_finalizar",
      expect.objectContaining({ p_estado: "cancelado" }),
    );
  });
  it("falha de rede, redirecionamento e resposta incompleta não são sucesso", async () => {
    for (const resposta of [
      new Response(null, { status: 302 }),
      json({ ...remoto, etag: undefined }),
      json({ ...remoto, id: "outro" }),
    ]) {
      const d = deps();
      d.fetcher.mockResolvedValueOnce(resposta);
      expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({ ok: false });
      expect(d.rpc).toHaveBeenLastCalledWith(
        "agenda_google_finalizar",
        expect.objectContaining({ p_estado: "erro" }),
      );
    }
    const d = deps();
    d.fetcher.mockRejectedValueOnce(new Error("offline"));
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({
      codigo: "GRAVACAO_NAO_CONFIRMADA",
    });
  });
  it("não anuncia sucesso se o banco não confirmar a associação", async () => {
    const d = deps();
    d.rpc.mockImplementation(async (nome: string) => ({
      data:
        nome === "is_active_member" || nome === "hub_google_permitido"
          ? true
          : nome === "agenda_google_preparar"
            ? { compromisso: { id }, vinculo: { evento_id: gid, operacao_id: op, etag: null } }
            : false,
      error: null,
    }));
    expect(await gravarAgendaUnificada({ id, dados }, d)).toMatchObject({
      codigo: "CONFIRMACAO_LOCAL",
    });
  });
  it("não duplica local/Google e permite retentar cancelamento ainda não confirmado", () => {
    const local = { ...dados, id } as Parameters<typeof pendentesNoPeriodo>[0][number];
    const v = { compromisso_id: id, evento_id: gid, estado: "erro" } as Parameters<
      typeof pendentesNoPeriodo
    >[1][number];
    const e = normalizarEventoGoogle(remoto)!;
    expect(pendentesNoPeriodo([local], [v], [e], [dados.inicio_data])).toEqual([]);
    expect(
      pendentesNoPeriodo([{ ...local, status: "cancelado" }], [v], [], [dados.inicio_data]),
    ).toHaveLength(1);
  });
});
