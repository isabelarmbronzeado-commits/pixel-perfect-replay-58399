import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
export type Membro = { id: string; nome_completo: string; ativo: boolean };
export type NomeCliente = { id: string; nome: string };
type Banco = Database & {
  public: Database["public"] & {
    Tables: Database["public"]["Tables"] & {
      processo_participantes: {
        Row: { processo_id: string; usuario_id: string };
        Insert: { processo_id: string; usuario_id: string };
        Update: never;
        Relationships: [];
      };
    };
    Functions: Database["public"]["Functions"] & {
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
    c.rpc("hub_clientes_compartilhados"),
    c.rpc("hub_equipe"),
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

/** Dona exclui qualquer documento do cliente; quem recebeu o cliente exclui só o que enviou. */
export const podeExcluirDocumentoCliente = (
  doc: { enviado_por: string | null },
  donoId: string | undefined,
  userId: string | undefined,
) => !!userId && (donoId === userId || doc.enviado_por === userId);

/** Só a dona escolhe com quem o cliente é compartilhado (cliente novo: quem está cadastrando). */
export const podeCompartilharCliente = (donoId: string | undefined, userId: string | undefined) =>
  !!userId && (donoId === undefined || donoId === userId);

/** Dona ou pessoa com quem o processo foi compartilhado podem editar dados, andamentos e documentos. */
export const podeEditarProcesso = (
  p: { proprietario_id?: string; participantes?: string[] | null },
  userId?: string,
) => !!userId && (p.proprietario_id === userId || !!p.participantes?.includes(userId));
