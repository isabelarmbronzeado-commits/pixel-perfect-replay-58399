import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type EnvioAgendaPush = {
  id: string;
  token: string;
  usuario_id: string;
  endpoint: string;
  p256dh: string;
  segredo: string;
  audiencia: boolean;
  dia_inteiro: boolean;
  minutos: number;
};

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
