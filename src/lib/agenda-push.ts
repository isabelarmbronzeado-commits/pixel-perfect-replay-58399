import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { EventoGoogle } from "./google-calendar";

/** Um alerta pop-up reservado para um aparelho (inclusão em processo/compromisso ou lembrete). */
export type EnvioAgendaPush =
  Database["public"]["Functions"]["hub_push_reservar"]["Returns"][number];

/**
 * Conteúdo cifrado enviado ao aparelho. Não leva títulos nem nomes de clientes:
 * a tela bloqueada mostra só o tipo do aviso; os detalhes ficam no Hub.
 */
export function conteudoPush(envio: EnvioAgendaPush) {
  return {
    tag: envio.notificacao_id,
    tipo: envio.tipo === "lembrete" ? "lembrete" : "adicao",
    assunto:
      envio.assunto === "processo"
        ? "processo"
        : envio.assunto === "google"
          ? "google"
          : "compromisso",
    alvo: envio.alvo,
    audiencia: envio.audiencia,
    diaInteiro: envio.dia_inteiro,
    minutos: envio.minutos,
  } as const;
}

/**
 * Somente o necessário para o lembrete de eventos do Google que começam hoje
 * (ou de dia inteiro hoje); o banco confere o horário de 30 minutos antes.
 */
export function eventosParaLembrete(
  eventos: Pick<
    EventoGoogle,
    "id" | "titulo" | "inicio_data" | "inicio_hora" | "dia_inteiro"
  >[],
  hoje: string,
) {
  return eventos
    .filter((e) => e.inicio_data >= hoje && (e.dia_inteiro || !!e.inicio_hora))
    .map((e) => ({
      id: e.id,
      titulo: e.titulo,
      inicio_data: e.inicio_data,
      inicio_hora: e.dia_inteiro ? null : e.inicio_hora,
      dia_inteiro: e.dia_inteiro,
    }));
}

/** Validade no serviço de push: lembrete até a hora do compromisso; inclusão por 12 h. */
export function validadePush(envio: EnvioAgendaPush) {
  if (envio.tipo !== "lembrete") return 43200;
  if (envio.dia_inteiro) return 3600;
  return Math.max(60, envio.minutos * 60);
}

type NotificacaoBanco = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Functions"> & {
    Functions: Omit<Database["public"]["Functions"],
      "agenda_push_inscrever" | "agenda_push_situacao" | "agenda_push_operacional" |
      "agenda_push_reservar" | "agenda_push_ainda_valido" | "agenda_push_finalizar" |
      "agenda_push_registrar_ciclo"
    > & {
      agenda_push_inscrever: {
        Args: { p_usuario: string; p_endpoint: string; p_p256dh: string; p_segredo: string };
        Returns: boolean;
      };
      agenda_push_situacao: {
        Args: { p_usuario: string; p_endpoint: string; p_remover: boolean };
        Returns: boolean;
      };
      agenda_push_operacional: { Args: Record<string, never>; Returns: boolean };
      agenda_push_reservar: { Args: Record<string, never>; Returns: EnvioAgendaPush[] };
      agenda_push_ainda_valido: {
        Args: { p_id: string; p_token: string; p_usuario: string };
        Returns: boolean;
      };
      agenda_push_finalizar: {
        Args: { p_id: string; p_token: string; p_resultado: string };
        Returns: undefined;
      };
      agenda_push_registrar_ciclo: { Args: Record<string, never>; Returns: undefined };
    };
  };
};

export function bancoAgendaPush(cliente: SupabaseClient<Database>) {
  return cliente as unknown as SupabaseClient<NotificacaoBanco>;
}

export function urlPush(endpoint: string) {
  try {
    const url = new URL(endpoint);
    const h = url.hostname;
    if (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      (h === "fcm.googleapis.com" ||
        h === "updates.push.services.mozilla.com" ||
        h === "web.push.apple.com" ||
        h.endsWith(".push.apple.com") ||
        h.endsWith(".notify.windows.com"))
    )
      return url;
  } catch {
    return null;
  }
  return null;
}
