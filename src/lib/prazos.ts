import type { Tables } from "@/integrations/supabase/types";

export type Prazo = Omit<Tables<"prazos">, "proprietario_id"> & {
  proprietario_id?: string;
  processos: {
    id: string;
    titulo: string;
    numero: string | null;
    arquivado: boolean;
    status: string;
  } | null;
  profiles: { nome_completo: string; email: string } | null;
};
export type StatusPrazo = Prazo["status"];
export const STATUS_PRAZO: Record<StatusPrazo, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
export const PRIORIDADE: Record<Prazo["prioridade"], string> = {
  baixa: "Baixa",
  normal: "Normal",
  alta: "Alta",
  urgente: "Urgente",
};
export type RelogioSP = { dia: string; hora: string };
// Nunca interpreta uma data sem horário como meia-noite UTC nem usa o fuso do aparelho.
export function relogioSP(agora: Date = new Date()): RelogioSP {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(agora);
  const p = Object.fromEntries(parts.map((v) => [v.type, v.value]));
  return {
    dia: `${p["year"]}-${p["month"]}-${p["day"]}`,
    hora: `${p["hour"]}:${p["minute"]}:${p["second"]}`,
  };
}
export function somarDias(dia: string, dias: number) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export const prazoAberto = (p: Pick<Prazo, "status">) =>
  p.status === "pendente" || p.status === "em_andamento";
export function prazoVencido(
  p: Pick<Prazo, "status" | "data_vencimento" | "hora_vencimento">,
  agora: RelogioSP,
) {
  if (!prazoAberto(p)) return false;
  const limite = p.hora_vencimento?.length === 5 ? `${p.hora_vencimento}:00` : p.hora_vencimento;
  return (
    p.data_vencimento < agora.dia ||
    (p.data_vencimento === agora.dia && !!limite && limite < agora.hora)
  );
}
export function situacaoPrazo(
  p: Prazo,
  agora: RelogioSP,
): "vencido" | "hoje" | "proximo" | "futuro" | "concluido" | "cancelado" {
  if (p.status === "concluido" || p.status === "cancelado") return p.status;
  if (prazoVencido(p, agora)) return "vencido";
  if (p.data_vencimento === agora.dia) return "hoje";
  return p.data_vencimento <= somarDias(agora.dia, 7) ? "proximo" : "futuro";
}
export function lembreteAtivo(p: Prazo, agora: RelogioSP) {
  return prazoAberto(p) && agora.dia >= somarDias(p.data_vencimento, -p.lembrete_dias);
}
export function ordenarPrazos(a: Prazo, b: Prazo) {
  return (
    `${a.data_vencimento}T${a.hora_vencimento || "23:59:59"}`.localeCompare(
      `${b.data_vencimento}T${b.hora_vencimento || "23:59:59"}`,
    ) || a.titulo.localeCompare(b.titulo)
  );
}
export function resumoPrazos(prazos: Prazo[], agora: RelogioSP) {
  const abertos = prazos.filter(prazoAberto).sort(ordenarPrazos);
  return {
    abertos,
    vencidos: abertos.filter((p) => prazoVencido(p, agora)),
    hoje: abertos.filter((p) => p.data_vencimento === agora.dia),
    proximos: abertos.filter(
      (p) => p.data_vencimento > agora.dia && p.data_vencimento <= somarDias(agora.dia, 7),
    ),
  };
}
export function erroPrazos(e: unknown) {
  const code = (e as { code?: string })?.code;
  if (code === "42P01" || code === "PGRST205" || code === "PGRST200")
    return "Falta instalar a atualização 0007_prazos_tarefas.sql no banco do hub.";
  if (code === "42501") return "Sua conta não tem permissão para esta operação.";
  if (code === "23503")
    return "O processo ou responsável não está mais disponível. Atualize a página.";
  return "Não foi possível concluir a operação. Confira sua conexão e tente novamente.";
}
export type FormPrazo = {
  titulo: string;
  descricao: string;
  tipo: Prazo["tipo"];
  processo_id: string;
  responsavel_id: string;
  data_vencimento: string;
  hora_vencimento: string;
  prioridade: Prazo["prioridade"];
  status: StatusPrazo;
  lembrete_dias: number;
};
export function formPrazo(p?: Prazo, processoId = ""): FormPrazo {
  return {
    titulo: p?.titulo ?? "",
    descricao: p?.descricao ?? "",
    tipo: p?.tipo ?? "prazo",
    processo_id: p?.processo_id ?? processoId,
    responsavel_id: p?.responsavel_id ?? "",
    data_vencimento: p?.data_vencimento ?? "",
    hora_vencimento: p?.hora_vencimento?.slice(0, 5) ?? "",
    prioridade: p?.prioridade ?? "normal",
    status: p?.status ?? "pendente",
    lembrete_dias: p?.lembrete_dias ?? 3,
  };
}
export function validarPrazo(v: FormPrazo) {
  if (!v.titulo.trim()) return "Informe o título.";
  if (v.tipo === "prazo" && !v.processo_id)
    return "Selecione o processo deste prazo. Para atividades sem processo, escolha Tarefa interna.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.data_vencimento)) return "Informe uma data final válida.";
  const d = new Date(`${v.data_vencimento}T12:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== v.data_vencimento)
    return "Informe uma data final válida.";
  if (v.hora_vencimento && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.hora_vencimento))
    return "Informe um horário válido.";
  return null;
}
