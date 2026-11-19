export type ItemChecklist = {
  id: string;
  titulo: string;
  urgente: boolean;
  anotacao: string | null;
  concluido: boolean;
  concluido_em: string | null;
  created_at: string;
};

export const TITULO_MAX = 200;
export const ANOTACAO_MAX = 5000;

/** Nome limpo, ou null quando vazio ou longo demais. */
export function tituloValido(titulo: string): string | null {
  const t = titulo.trim().replace(/\s+/g, " ");
  return t.length >= 1 && t.length <= TITULO_MAX ? t : null;
}

/** Pendentes primeiro (urgentes no topo, depois as mais antigas); concluídas por último, as mais recentes antes. */
export function ordenarChecklist(itens: ItemChecklist[]): ItemChecklist[] {
  return [...itens].sort((a, b) => {
    if (a.concluido !== b.concluido) return a.concluido ? 1 : -1;
    if (a.concluido) return (b.concluido_em ?? "").localeCompare(a.concluido_em ?? "");
    if (a.urgente !== b.urgente) return a.urgente ? -1 : 1;
    return a.created_at.localeCompare(b.created_at);
  });
}
