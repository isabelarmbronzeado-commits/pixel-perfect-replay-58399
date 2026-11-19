import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type TabelaExclusao = "clientes" | "processos";
export type Impedimentos = Partial<
  Record<"processos" | "prazos" | "compromissos" | "lancamentos" | "documentos", number>
>;

const ROTULOS: Record<string, [string, string]> = {
  processos: ["processo vinculado", "processos vinculados"],
  prazos: ["prazo", "prazos"],
  compromissos: ["compromisso", "compromissos"],
  lancamentos: ["lançamento financeiro", "lançamentos financeiros"],
};

/** Itens que impedem a exclusão (documentos são apagados junto e não bloqueiam). */
export function mensagemImpedimento(tabela: TabelaExclusao, imp: Impedimentos): string | null {
  const itens = Object.entries(ROTULOS)
    .map(([chave, [um, varios]]) => {
      const n = Number(imp[chave as keyof Impedimentos] ?? 0);
      return n > 0 ? `${n} ${n === 1 ? um : varios}` : null;
    })
    .filter(Boolean) as string[];
  if (!itens.length) return null;
  const lista = itens.length > 1 ? `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}` : itens[0];
  const alvo = tabela === "clientes" ? "Este cliente" : "Este processo";
  return `${alvo} ainda tem ${lista}. Exclua ou desvincule esses itens antes de excluí-lo.`;
}

const BUCKET = { clientes: "documentos-clientes", processos: "documentos" } as const;

export class ExclusaoBloqueada extends Error {}

/** Confere vínculos no servidor, remove os arquivos privados e então exclui o registro. */
export async function excluirRegistro(
  db: SupabaseClient<Database>,
  tabela: TabelaExclusao,
  id: string,
): Promise<void> {
  const { data: imp, error: ei } = await db.rpc("hub_impedimentos_exclusao", {
    p_tabela: tabela,
    p_id: id,
  });
  if (ei) throw new ExclusaoBloqueada("Somente quem cadastrou este registro pode excluí-lo.");
  const bloqueio = mensagemImpedimento(tabela, (imp ?? {}) as Impedimentos);
  if (bloqueio) throw new ExclusaoBloqueada(bloqueio);

  const { data: docs, error: ed } =
    tabela === "clientes"
      ? await db.from("cliente_documentos").select("id,storage_path").eq("cliente_id", id)
      : await db.from("processo_documentos").select("id,storage_path").eq("processo_id", id);
  if (ed) throw new Error("Não foi possível conferir os documentos. Nada foi excluído.");
  const caminhos = (docs ?? []).map((d) => d.storage_path);
  for (let i = 0; i < caminhos.length; i += 100) {
    const { error } = await db.storage.from(BUCKET[tabela]).remove(caminhos.slice(i, i + 100));
    if (error) throw new Error("Não foi possível remover os documentos. O registro foi preservado.");
  }
  if (tabela === "clientes" && caminhos.length) {
    const { error } = await db.from("cliente_documentos").delete().eq("cliente_id", id);
    if (error) throw new Error("Os arquivos foram removidos, mas o cadastro permanece. Tente de novo.");
  }
  const { data, error } = await db.from(tabela).delete().eq("id", id).select("id");
  if (error?.code === "23503")
    throw new ExclusaoBloqueada("Surgiu um novo item vinculado. Atualize a página e tente de novo.");
  if (error || !data?.length) throw new Error("Não foi possível excluir. Tente novamente.");
}
