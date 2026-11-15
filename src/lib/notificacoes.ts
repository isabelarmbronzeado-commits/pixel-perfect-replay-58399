import type { Database } from "@/integrations/supabase/types";

export type Notificacao =
  Database["public"]["Functions"]["hub_listar_notificacoes"]["Returns"][number];

/** Tempo que uma notificação marcada como lida continua visível antes de sumir. */
export const SOME_APOS_LIDA_MS = 4000;

/**
 * Mostra as não lidas e, por alguns segundos, as que acabaram de ser marcadas
 * como lidas nesta tela; depois disso somem do sininho.
 */
export function notificacoesVisiveis(
  lista: Notificacao[],
  lidasAgora: Record<string, number>,
  agora: number,
): Notificacao[] {
  return lista.filter((n) => {
    if (!n.lida_em) return true;
    const marcada = lidasAgora[n.id];
    return marcada !== undefined && agora - marcada < SOME_APOS_LIDA_MS;
  });
}

export const contarNaoLidas = (lista: Notificacao[]) => lista.filter((n) => !n.lida_em).length;

const horaSP = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  hour: "2-digit",
  minute: "2-digit",
});

export const ehLembrete = (n: Notificacao) => n.tipo === "lembrete";

export function textoNotificacao(n: Notificacao) {
  const autor = n.autor_nome?.trim() || "Um colega";
  const titulo = n.titulo?.trim() || "sem título";
  if (ehLembrete(n)) {
    if (n.dia_inteiro || !n.inicio) return `Lembrete: “${titulo}” é hoje (dia inteiro)`;
    return `Lembrete: “${titulo}” começa às ${horaSP.format(new Date(n.inicio))}`;
  }
  return n.processo_id
    ? `${autor} adicionou você ao processo “${titulo}”`
    : `${autor} adicionou você ao compromisso “${titulo}”`;
}

export function quandoNotificacao(iso: string, agora: number) {
  const diff = Math.max(0, agora - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}
