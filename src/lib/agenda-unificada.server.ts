import { bancoPrivado } from "./acesso-privado";
import type { Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { OFFICE_CALENDAR_ID } from "./google-calendar-config";
import { instanteSP, formCompromisso, type Compromisso } from "./agenda";
import { somarDias } from "./prazos";
import { eventoGoogleSchema, normalizarEventoGoogle } from "./google-calendar";
import {
  linhaCompromisso,
  salvarUnificadoSchema,
  type ClienteAgenda,
  type SalvarUnificado,
  type ResultadoGravacao,
} from "./agenda-unificada";
import type { Json } from "@/integrations/supabase/types";
type Deps = {
  banco: ClienteAgenda;
  userId: string;
  env: Record<string, string | undefined>;
  fetcher: typeof fetch;
};
const reservaSchema = z.object({
  compromisso: z.object({ id: z.string().uuid() }),
  vinculo: z.object({
    evento_id: z.string().regex(/^[a-zA-Z0-9_-]{1,1024}$/),
    operacao_id: z.string().uuid(),
    etag: z.string().nullable(),
  }),
});
const falha = (codigo: string, mensagem: string): ResultadoGravacao => ({
  ok: false,
  codigo,
  mensagem,
});
function mensagemHttp(status: number) {
  return status === 412
    ? "O evento foi alterado no Google desde que você o abriu. Atualize a agenda e confira a versão mais recente antes de salvar."
    : status === 403 || status === 401
      ? "A conexão não permitiu gravar no Google. Confira se a conta tem permissão de edição da Agenda Jurídica."
      : status === 404 || status === 410
        ? "O evento não está mais disponível no Google. Atualize a agenda."
        : "Não foi possível confirmar a gravação no Google. O registro permanece pendente no hub para tentar novamente.";
}
export async function gravarAgendaUnificada(
  input: SalvarUnificado,
  d: Deps,
): Promise<ResultadoGravacao> {
  const { data: ativo, error: erroAtivo } = await d.banco.rpc("is_active_member", {
    _user_id: d.userId,
  });
  if (erroAtivo || ativo !== true)
    return falha("ACESSO_NEGADO", "Sua conta precisa estar ativa no escritório.");
  const { data: google, error: eg } = await bancoPrivado(
    d.banco as unknown as SupabaseClient<Database>,
  ).rpc("hub_google_permitido");
  if (eg || !google) return falha("ACESSO_NEGADO", "A conexão Google é exclusiva da proprietária.");
  const validado = salvarUnificadoSchema.safeParse(input);
  if (!validado.success)
    return falha(
      "DADOS_INVALIDOS",
      validado.error.issues[0]?.message ?? "Confira os campos do compromisso.",
    );
  const v = validado.data;
  const projeto = d.env["LOVABLE_API_KEY"],
    conexao = d.env["GOOGLE_CALENDAR_API_KEY"];
  if (!projeto || !conexao)
    return falha(
      "CONFIGURACAO_PENDENTE",
      "A conexão Google precisa estar disponível no servidor do projeto.",
    );
  const reservaArgs = {
    p_id: v.id,
    p_dados: linhaCompromisso(v.dados),
    p_google_id: v.googleId ?? null,
    p_etag: v.etag ?? null,
  };
  const { data: preparado, error } =
    v.participantes === undefined
      ? await d.banco.rpc("agenda_google_preparar", reservaArgs)
      : await d.banco.rpc("agenda_google_preparar_com_participantes", {
          ...reservaArgs,
          p_participantes: v.participantes,
        });
  if (error)
    return falha(
      error.code,
      ["42883", "PGRST202", "42P01"].includes(error.code)
        ? v.participantes === undefined
          ? "Instale 0011_agenda_unificada.sql no banco antes de usar a agenda unificada."
          : "Instale 0015_agenda_compromissos_compartilhados.sql no banco para compartilhar."
        : error.code === "22023" &&
            error.message === "Selecione somente outros membros ativos do escritório."
          ? error.message
          : error.code === "55P03"
            ? "Uma gravação desse evento está em andamento. Aguarde e tente novamente."
            : "Não foi possível preparar o compromisso. Atualize a página e confira seus vínculos.",
    );
  const reserva = reservaSchema.safeParse(preparado);
  if (!reserva.success)
    return falha("RESERVA_INVALIDA", "Não foi possível confirmar a reserva da gravação.");
  const id = reserva.data.compromisso.id,
    gid = reserva.data.vinculo.evento_id,
    op = reserva.data.vinculo.operacao_id;
  // Chamada solta: no servidor publicado, fetch chamado como método de outro objeto
  // ("d.fetcher(...)") é recusado com "Illegal invocation" antes de chegar ao Google.
  const fetcher = d.fetcher;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  async function terminar(
    estado: "sincronizado" | "cancelado" | "erro",
    etag: string | null = null,
    evento: Json | null = null,
  ) {
    const r = await d.banco.rpc("agenda_google_finalizar", {
      p_id: id,
      p_operacao: op,
      p_estado: estado,
      p_etag: etag,
      p_evento: evento,
    });
    return !r.error && r.data === true;
  }
  async function api(
    method: "GET" | "POST" | "PATCH",
    sufixo: string,
    body?: unknown,
    etag?: string,
  ) {
    const url = new URL(
      `https://connector-gateway.lovable.dev/google_calendar/calendar/v3/calendars/${encodeURIComponent(OFFICE_CALENDAR_ID)}/events${sufixo}`,
    );
    if (method !== "GET") url.searchParams.set("sendUpdates", "none");
    return fetcher(url, {
      method,
      headers: {
        Authorization: `Bearer ${projeto}`,
        "X-Connection-Api-Key": conexao!,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(etag ? { "If-Match": etag } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
      redirect: "manual",
    });
  }
  async function erroRemoto(status: number) {
    await terminar("erro");
    return falha(status === 412 ? "CONFLITO_GOOGLE" : "GRAVACAO_GOOGLE", mensagemHttp(status));
  }
  try {
    const caminho = `/${encodeURIComponent(gid)}`;
    const start = v.dados.dia_inteiro
      ? { date: v.dados.inicio_data, dateTime: null, timeZone: null }
      : {
          date: null,
          dateTime: new Date(instanteSP(v.dados.inicio_data, v.dados.inicio_hora)).toISOString(),
          timeZone: "America/Sao_Paulo",
        };
    const end = v.dados.dia_inteiro
      ? { date: somarDias(v.dados.fim_data, 1), dateTime: null, timeZone: null }
      : {
          date: null,
          dateTime: new Date(instanteSP(v.dados.fim_data, v.dados.fim_hora)).toISOString(),
          timeZone: "America/Sao_Paulo",
        };
    const descricao = [
      v.dados.descricao.trim(),
      v.dados.link.trim() ? `Link da audiência: ${v.dados.link.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    let resposta: Response;
    let recuperado = false;
    if (v.googleId || reserva.data.vinculo.etag) {
      const atual = await api("GET", caminho);
      if ((atual.status === 404 || atual.status === 410) && v.dados.status === "cancelado") {
        if (!(await terminar("cancelado")))
          return falha(
            "CONFIRMACAO_LOCAL",
            "Cancelamento confirmado no Google, mas o hub precisa ser atualizado.",
          );
        return { ok: true, id, googleId: gid, mensagem: "Compromisso cancelado." };
      }
      if (!atual.ok) return erroRemoto(atual.status);
      const remoto = eventoGoogleSchema.parse(await atual.json());
      if (remoto.id !== gid) throw new Error("Evento incompatível");
      if (remoto.status === "cancelled") {
        await terminar("cancelado");
        return v.dados.status === "cancelado"
          ? { ok: true, id, googleId: gid, mensagem: "Compromisso já cancelado." }
          : falha(
              "EVENTO_CANCELADO",
              "Este evento foi cancelado no Google. Crie um novo agendamento.",
            );
      }
      const esperado = v.etag ?? reserva.data.vinculo.etag;
      // Excluir não depende da versão vista antes: o Google muda a versão sozinho
      // (lembretes, convites), e exigir igualdade deixava o registro preso em erro.
      // A gravação ainda usa a versão atual (If-Match) para não atropelar uma edição simultânea.
      if (
        v.dados.status !== "cancelado" &&
        (!esperado || !remoto.etag || esperado !== remoto.etag)
      )
        return erroRemoto(412);
      const base = normalizarEventoGoogle(remoto)!;
      const corpo: Record<string, unknown> =
        v.dados.status === "cancelado"
          ? { status: "cancelled" }
          : {
              ...(v.dados.titulo !== base.titulo ? { summary: v.dados.titulo } : {}),
              ...(v.dados.local !== base.local ? { location: v.dados.local } : {}),
              ...(v.dados.descricao !== base.descricao || v.dados.link !== (base.reuniao ?? "")
                ? { description: descricao }
                : {}),
              ...(v.dados.inicio_data !== base.inicio_data ||
              v.dados.fim_data !== base.fim_data ||
              (!v.dados.dia_inteiro &&
                (v.dados.inicio_hora !== base.inicio_hora?.slice(0, 5) ||
                  v.dados.fim_hora !== base.fim_hora?.slice(0, 5))) ||
              v.dados.dia_inteiro !== base.dia_inteiro
                ? { start, end }
                : {}),
            };
      resposta = Object.keys(corpo).length
        ? await api("PATCH", caminho, corpo, remoto.etag)
        : new Response(JSON.stringify(remoto));
    } else {
      if (v.dados.status === "cancelado") {
        await terminar("cancelado");
        return {
          ok: true,
          id,
          googleId: gid,
          mensagem: "Registro cancelado antes do envio ao Google.",
        };
      }
      resposta = await api("POST", "", {
        id: gid,
        summary: v.dados.titulo,
        description: descricao,
        location: v.dados.local,
        start,
        end,
        status: "confirmed",
        extendedProperties: { private: { bronzeado_hub_id: id } },
        reminders: { useDefault: true },
      });
      if (resposta.status === 409) {
        resposta = await api("GET", caminho);
        if (resposta.ok) {
          const bruto: unknown = await resposta.json();
          const origem = z
            .object({
              extendedProperties: z.object({
                private: z.object({ bronzeado_hub_id: z.literal(id) }),
              }),
            })
            .safeParse(bruto);
          if (!origem.success) {
            await terminar("erro");
            return falha(
              "ID_OCUPADO",
              "Não foi possível confirmar que o evento existente pertence a este registro.",
            );
          }
          recuperado = true;
          resposta = new Response(JSON.stringify(bruto));
        }
      }
    }
    if (!resposta.ok) return erroRemoto(resposta.status);
    const bruto = eventoGoogleSchema.parse(await resposta.json());
    if (bruto.id !== gid || !bruto.etag) throw new Error("Resposta incompleta");
    if (v.dados.status === "cancelado" || bruto.status === "cancelled") {
      if (!(await terminar("cancelado", bruto.etag ?? null)))
        return falha(
          "CONFIRMACAO_LOCAL",
          "O Google confirmou o cancelamento, mas falta atualizar o vínculo local. Atualize a agenda.",
        );
      return { ok: true, id, googleId: gid, mensagem: "Compromisso cancelado no Google Agenda." };
    }
    const evento = normalizarEventoGoogle(bruto);
    if (!evento) throw new Error("Retorno inválido");
    if (!(await terminar("sincronizado", bruto.etag ?? null, evento as unknown as Json)))
      return falha(
        "CONFIRMACAO_LOCAL",
        "O Google confirmou a gravação, mas o vínculo local precisa ser conferido. Atualize a agenda antes de tentar novamente.",
      );
    return {
      ok: true,
      id,
      googleId: gid,
      mensagem: recuperado
        ? "O evento já estava no Google. Sua versão atual foi preservada; confira os detalhes antes de editar."
        : "Compromisso salvo na Agenda Jurídica do Google.",
    };
  } catch {
    await terminar("erro");
    return falha(
      "GRAVACAO_NAO_CONFIRMADA",
      "Não foi possível confirmar a gravação completa. O registro ficou pendente no hub. Tente novamente no mesmo registro para evitar duplicações.",
    );
  } finally {
    clearTimeout(timer);
  }
}
export async function publicarCompromisso(id: string, d: Deps): Promise<ResultadoGravacao> {
  const { data: ativo, error } = await d.banco.rpc("is_active_member", { _user_id: d.userId });
  if (error || ativo !== true) return falha("ACESSO_NEGADO", "Sua conta precisa estar ativa.");
  const { data: google, error: eg } = await bancoPrivado(
    d.banco as unknown as SupabaseClient<Database>,
  ).rpc("hub_google_permitido");
  if (eg || !google) return falha("ACESSO_NEGADO", "A conexão Google é exclusiva da proprietária.");
  const { data: anterior, error: ev } = await d.banco
    .from("agenda_google_vinculos")
    .select("*")
    .eq("compromisso_id", id)
    .maybeSingle();
  if (ev) return falha("MIGRACAO_PENDENTE", "Instale 0011_agenda_unificada.sql.");
  if (anterior?.estado === "cancelado")
    return falha(
      "EVENTO_CANCELADO",
      "Este registro foi cancelado. Crie um novo compromisso para agendar novamente.",
    );
  if (anterior?.estado === "sincronizado")
    return {
      ok: true,
      id,
      googleId: anterior.evento_id,
      mensagem: "Este registro já está vinculado ao Google.",
    };
  const { data: c, error: ec } = await d.banco
    .from("compromissos")
    .select("*")
    .eq("id", id)
    .single();
  if (ec || !c) return falha("REGISTRO_INDISPONIVEL", "Compromisso indisponível.");
  return gravarAgendaUnificada({ id, dados: formCompromisso(c as Compromisso) }, d);
}
