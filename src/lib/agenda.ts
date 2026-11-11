import type { Tables } from "@/integrations/supabase/types";
import { dataValida } from "@/lib/financeiro";
import { somarDias, relogioSP, type RelogioSP } from "@/lib/prazos";
export type Compromisso = Omit<Tables<"compromissos">, "proprietario_id" | "participantes"> & {
  participantes?: string[];
  proprietario_id?: string;
  clientes: { nome: string } | null;
  processos: {
    id: string;
    titulo: string;
    numero: string | null;
    arquivado: boolean;
    status: string;
  } | null;
  profiles: { nome_completo: string; email: string } | null;
};
export const TIPO_COMPROMISSO: Readonly<Record<string, string>> = {
  audiencia: "Audiência",
  reuniao: "Reunião",
  atendimento: "Atendimento",
  diligencia: "Diligência",
  prazo: "Prazo",
  outro: "Outro",
} as const;
export const STATUS_COMPROMISSO: Readonly<Record<string, string>> = {
  agendado: "Agendado",
  realizado: "Realizado",
  cancelado: "Cancelado",
} as const;
export function ocorreNoDia(c: Compromisso, dia: string) {
  if (c.inicio_data > dia || c.fim_data < dia) return false;
  // Fim cravado em meia-noite não ocupa o dia seguinte.
  if (
    !c.dia_inteiro &&
    c.fim_data === dia &&
    c.inicio_data < dia &&
    c.fim_hora?.slice(0, 5) === "00:00"
  )
    return false;
  return true;
}
export const ordenarCompromissos = (a: Compromisso, b: Compromisso) =>
  Number(b.dia_inteiro) - Number(a.dia_inteiro) ||
  `${a.inicio_data}T${a.inicio_hora || "00:00:00"}`.localeCompare(
    `${b.inicio_data}T${b.inicio_hora || "00:00:00"}`,
  ) ||
  a.titulo.localeCompare(b.titulo);
export function semanaAgenda(dia: string) {
  const d = new Date(`${dia}T12:00:00Z`);
  const deslocamento = (d.getUTCDay() + 6) % 7;
  const inicio = somarDias(dia, -deslocamento);
  return Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
}
export function gradeMesAgenda(dia: string) {
  const primeiro = `${dia.slice(0, 7)}-01`;
  const inicio = semanaAgenda(primeiro)[0]!;
  return Array.from({ length: 42 }, (_, i) => somarDias(inicio, i));
}
export function mudarMesAgenda(dia: string, meses: number) {
  const [ano = 0, mes = 1, d = 1] = dia.split("-").map(Number);
  const date = new Date(Date.UTC(ano, mes - 1 + meses, 1, 12));
  date.setUTCDate(
    Math.min(d, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()),
  );
  return date.toISOString().slice(0, 10);
}
export const linkSeguro = (value: string) => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};
// Converte hora civil de São Paulo para um instante usando Intl, sem fixar UTC-3.
export function instanteSP(dia: string, hora: string) {
  const desejado = Date.parse(`${dia}T${hora.length === 5 ? hora + ":00" : hora}Z`);
  let timestamp = desejado;
  for (let i = 0; i < 3; i++) {
    const local = relogioSP(new Date(timestamp));
    const comoUTC = Date.parse(`${local.dia}T${local.hora}Z`);
    timestamp += desejado - comoUTC;
  }
  return timestamp;
}
export function lembreteCompromisso(c: Compromisso, agora: RelogioSP) {
  if (c.status !== "agendado") return false;
  if (c.dia_inteiro)
    return (
      agora.dia === c.inicio_data ||
      (c.lembrete_minutos === 1440 && agora.dia === somarDias(c.inicio_data, -1))
    );
  const inicio = instanteSP(c.inicio_data, c.inicio_hora!);
  const atual = instanteSP(agora.dia, agora.hora);
  return atual <= inicio && inicio - atual <= c.lembrete_minutos * 60000;
}
export function erroAgenda(e: unknown) {
  const code = (e as { code?: string })?.code;
  if (["42P01", "PGRST205", "PGRST200", "PGRST202", "42883"].includes(code ?? ""))
    return "Falta instalar a atualização 0009_agenda.sql no banco do hub.";
  if (code === "42501") return "Sua conta não tem permissão para esta operação.";
  if (code === "23505") return "Já existe um compromisso para esse prazo. Atualize a agenda.";
  return "Não foi possível salvar ou consultar a agenda. Confira sua conexão e tente novamente.";
}
export type FormCompromisso = {
  titulo: string;
  tipo: Compromisso["tipo"];
  descricao: string;
  inicio_data: string;
  inicio_hora: string;
  fim_data: string;
  fim_hora: string;
  dia_inteiro: boolean;
  local: string;
  link: string;
  processo_id: string;
  cliente_id: string;
  responsavel_id: string;
  status: Compromisso["status"];
  lembrete_minutos: number;
};
export function formCompromisso(
  c?: Compromisso,
  dia = relogioSP().dia,
  processoId = "",
): FormCompromisso {
  return {
    titulo: c?.titulo ?? "",
    tipo: c?.tipo ?? "reuniao",
    descricao: c?.descricao ?? "",
    inicio_data: c?.inicio_data ?? dia,
    inicio_hora: c?.inicio_hora?.slice(0, 5) ?? "09:00",
    fim_data: c?.fim_data ?? dia,
    fim_hora: c?.fim_hora?.slice(0, 5) ?? "10:00",
    dia_inteiro: c?.dia_inteiro ?? false,
    local: c?.local ?? "",
    link: c?.link ?? "",
    processo_id: c?.processo_id ?? processoId,
    cliente_id: c?.cliente_id ?? "",
    responsavel_id: c?.responsavel_id ?? "",
    status: c?.status ?? "agendado",
    lembrete_minutos: c?.lembrete_minutos ?? 30,
  };
}
export function validarCompromisso(v: FormCompromisso) {
  if (!v.titulo.trim()) return "Informe o título do compromisso.";
  if (!dataValida(v.inicio_data) || !dataValida(v.fim_data)) return "Informe datas válidas.";
  if (v.fim_data < v.inicio_data) return "A data final não pode ser anterior à inicial.";
  if (!v.dia_inteiro) {
    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.inicio_hora) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.fim_hora)
    )
      return "Informe horários válidos.";
    if (`${v.fim_data}T${v.fim_hora}` <= `${v.inicio_data}T${v.inicio_hora}`)
      return "O término deve ser posterior ao início.";
  }
  if (v.link.trim() && !linkSeguro(v.link.trim()))
    return "Informe um link completo começando com https:// ou http://.";
  return null;
}
