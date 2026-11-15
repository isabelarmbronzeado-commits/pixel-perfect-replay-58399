import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
export type Membro = { id: string; nome_completo: string; ativo: boolean };
export type NomeCliente = { id: string; nome: string };
export type NotificacaoHub = {
  id: string;
  processo_id: string | null;
  compromisso_id: string | null;
  titulo: string;
  autor_nome: string;
  criada_em: string;
  lida_em: string | null;
  nao_lidas: number;
};
type RegistroNotificacao = Omit<NotificacaoHub, "titulo" | "nao_lidas"> & {
  destinatario_id: string;
};
type Banco = Database & {
  public: Database["public"] & {
    Tables: Database["public"]["Tables"] & {
      hub_notificacoes: {
        Row: RegistroNotificacao;
        Insert: never;
        Update: { lida_em: string };
        Relationships: [];
      };
      processo_participantes: {
        Row: { processo_id: string; usuario_id: string };
        Insert: { processo_id: string; usuario_id: string };
        Update: never;
        Relationships: [];
      };
    };
    Functions: Database["public"]["Functions"] & {
      hub_listar_notificacoes: { Args: Record<string, never>; Returns: NotificacaoHub[] };
      hub_google_permitido: { Args: Record<string, never>; Returns: boolean };
      hub_equipe: { Args: Record<string, never>; Returns: Membro[] };
      hub_clientes_compartilhados: { Args: Record<string, never>; Returns: NomeCliente[] };
      salvar_processo_compartilhado: {
        Args: {
          p_id: string | null;
          p_dados: Json;
          p_clientes: string[];
          p_participantes: string[];
        };
        Returns: string;
      };
    };
  };
};
export const bancoPrivado = (b: SupabaseClient<Database>) => b as unknown as SupabaseClient<Banco>;
export const podeEditarRegistro = (
  r: { proprietario_id?: string; created_by?: string | null },
  userId?: string,
) => !!userId && r.proprietario_id === userId;

export async function completarIdentificacao<
  T extends {
    cliente_id?: string | null;
    responsavel_id?: string | null;
    clientes?: { nome: string } | null;
    profiles?: { nome_completo: string; email: string } | null;
  },
>(b: SupabaseClient<Database>, linhas: T[]): Promise<T[]> {
  const c = bancoPrivado(b);
  const [{ data: nomes, error: en }, { data: equipe, error: ee }] = await Promise.all([
    c.rpc("hub_clientes_compartilhados", {}),
    c.rpc("hub_equipe", {}),
  ]);
  if (en || ee) throw en ?? ee;
  return linhas.map((r) => ({
    ...r,
    clientes:
      r.clientes ??
      (nomes?.find((n) => n.id === r.cliente_id)
        ? { nome: nomes.find((n) => n.id === r.cliente_id)!.nome }
        : null),
    profiles:
      r.profiles ??
      (equipe?.find((p) => p.id === r.responsavel_id)
        ? { nome_completo: equipe.find((p) => p.id === r.responsavel_id)!.nome_completo, email: "" }
        : null),
  }));
}
