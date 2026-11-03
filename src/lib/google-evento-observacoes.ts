import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { OFFICE_CALENDAR_ID } from "./google-calendar-config";
export type ObservacaoGoogle = {
  calendario_id: string;
  evento_id: string;
  observacoes: string;
  created_by: string | null;
  created_at: string;
  updated_by: string | null;
  updated_at: string;
};
type BancoObservacoes = Database & {
  public: Database["public"] & {
    Tables: Database["public"]["Tables"] & {
      google_evento_observacoes: {
        Row: ObservacaoGoogle;
        Insert: { calendario_id: string; evento_id: string; observacoes: string };
        Update: { observacoes?: string };
        Relationships: [];
      };
    };
  };
};
// Extensão local de tipos: não substitui o arquivo gerado pelo banco nem o cliente autenticado.
const banco = supabase as unknown as SupabaseClient<BancoObservacoes>;
export async function lerObservacaoGoogle(eventoId: string) {
  const { data, error } = await banco
    .from("google_evento_observacoes")
    .select("*")
    .eq("calendario_id", OFFICE_CALENDAR_ID)
    .eq("evento_id", eventoId)
    .maybeSingle();
  if (error) throw error;
  return data;
}
export async function salvarObservacaoGoogle(eventoId: string, observacoes: string) {
  const { data, error } = await banco
    .from("google_evento_observacoes")
    .upsert(
      { calendario_id: OFFICE_CALENDAR_ID, evento_id: eventoId, observacoes },
      { onConflict: "calendario_id,evento_id" },
    )
    .select("*")
    .single();
  if (error || !data) throw error ?? new Error("Registro indisponível");
  return data;
}
export function erroObservacaoGoogle(e: unknown) {
  const code = (e as { code?: string })?.code;
  if (code === "42P01" || code === "PGRST205")
    return "Falta instalar 0010_google_evento_observacoes.sql no banco do hub.";
  if (code === "42501") return "Sua conta não tem permissão para acessar estas observações.";
  return "Não foi possível carregar ou salvar as observações. Tente novamente.";
}
export function linksObservacoes(texto: string) {
  const links = new Set<string>();
  for (const candidato of texto.match(/https?:\/\/[^\s<>"']+/gi) ?? []) {
    const valor = candidato.replace(/[.,;!?\])}]+$/g, "");
    try {
      const url = new URL(valor);
      if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password)
        links.add(url.href);
    } catch {
      /* texto sem URL completa não vira link */
    }
  }
  return [...links];
}
