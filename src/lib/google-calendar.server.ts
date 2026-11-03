import { OFFICE_CALENDAR_ID } from "./google-calendar-config";
import { instanteSP } from "./agenda";
import {
  periodoGoogleSchema,
  paginaGoogleSchema,
  normalizarEventoGoogle,
  ordenarEventosGoogle,
  type ResultadoGoogle,
  type EventoGoogle,
  type PeriodoGoogle,
} from "./google-calendar";

type Dependencias = {
  verificarMembro: () => Promise<boolean>;
  env: Record<string, string | undefined>;
  fetcher: typeof fetch;
};
export async function carregarAgendaJuridica(
  periodo: PeriodoGoogle,
  { verificarMembro, env, fetcher }: Dependencias,
): Promise<ResultadoGoogle> {
  const falha = (codigo: string, mensagem: string): ResultadoGoogle => ({
    ok: false,
    codigo,
    mensagem,
  });
  try {
    if (!(await verificarMembro()))
      return falha(
        "ACESSO_NEGADO",
        "Sua conta precisa estar ativa no escritório para consultar a Agenda Jurídica.",
      );
  } catch {
    return falha("ACESSO_NEGADO", "Não foi possível verificar sua permissão de acesso.");
  }
  const validacao = periodoGoogleSchema.safeParse(periodo);
  if (!validacao.success)
    return falha("PERIODO_INVALIDO", "Selecione um período válido de até 45 dias.");
  const projeto = env["LOVABLE_API_KEY"],
    conexao = env["GOOGLE_CALENDAR_API_KEY"];
  if (!projeto || !conexao)
    return falha(
      "CONFIGURACAO_PENDENTE",
      "A conexão foi escolhida, mas faltam as credenciais de servidor da integração neste ambiente. Confira a vinculação do Google Calendar ao projeto no Lovable.",
    );
  const eventos = new Map<string, EventoGoogle>();
  const tokens = new Set<string>();
  let token: string | undefined;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    for (let pagina = 0; pagina < 20; pagina++) {
      const url = new URL(
        `https://connector-gateway.lovable.dev/google_calendar/calendar/v3/calendars/${encodeURIComponent(OFFICE_CALENDAR_ID)}/events`,
      );
      url.search = new URLSearchParams({
        timeMin: new Date(instanteSP(validacao.data.inicio, "00:00")).toISOString(),
        timeMax: new Date(instanteSP(validacao.data.fim, "00:00")).toISOString(),
        singleEvents: "true",
        orderBy: "startTime",
        showDeleted: "false",
        timeZone: "America/Sao_Paulo",
        maxResults: "250",
        fields:
          "kind,items(id,status,summary,description,location,htmlLink,hangoutLink,start,end,conferenceData(entryPoints)),nextPageToken",
        ...(token ? { pageToken: token } : {}),
      }).toString();
      const resposta = await fetcher(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${projeto}`,
          "X-Connection-Api-Key": conexao,
          Accept: "application/json",
        },
        signal: controller.signal,
        cache: "no-store",
        redirect: "error",
      });
      if (!resposta.ok) {
        if ([401, 403].includes(resposta.status))
          return falha(
            "CONEXAO_SEM_ACESSO",
            "A conexão não autorizou a consulta. Confira as permissões de leitura da Agenda Jurídica e a vinculação do conector no Lovable.",
          );
        if (resposta.status === 404)
          return falha(
            "CALENDARIO_INDISPONIVEL",
            "A Agenda Jurídica não foi encontrada para a conta conectada. Confira se essa conta tem acesso ao calendário selecionado.",
          );
        if (resposta.status === 429)
          return falha(
            "LIMITE_TEMPORARIO",
            "O serviço limitou as consultas. Aguarde um momento e tente atualizar.",
          );
        return falha(
          "SERVICO_INDISPONIVEL",
          "O Google Agenda está indisponível neste momento. Tente atualizar em instantes.",
        );
      }
      const dados = paginaGoogleSchema.parse(await resposta.json());
      for (const item of dados.items) {
        const e = normalizarEventoGoogle(item);
        if (e) eventos.set(e.id, e);
      }
      token = dados.nextPageToken;
      if (!token)
        return {
          ok: true,
          eventos: [...eventos.values()].sort(ordenarEventosGoogle),
          consultadoEm: new Date().toISOString(),
        };
      if (tokens.has(token))
        return falha(
          "RESPOSTA_INCOMPLETA",
          "Não foi possível concluir todas as páginas da consulta. Tente um período menor.",
        );
      tokens.add(token);
    }
    return falha(
      "RESPOSTA_INCOMPLETA",
      "Há muitos eventos para esta consulta. Selecione Dia ou Semana para reduzir o período.",
    );
  } catch {
    return falha(
      "FALHA_CONSULTA",
      "Não foi possível carregar todos os eventos da Agenda Jurídica. Confira a conexão e tente atualizar. Nenhuma lista parcial foi apresentada.",
    );
  } finally {
    clearTimeout(timeout);
  }
}
