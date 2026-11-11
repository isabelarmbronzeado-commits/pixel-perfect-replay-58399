import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import type { Compromisso, FormCompromisso } from "./agenda";
import { validarCompromisso } from "./agenda";
import { eventoGoogleNoDia, type EventoGoogle } from "./google-calendar";
export type VinculoGoogle = {
  compromisso_id: string;
  evento_id: string;
  etag: string | null;
  estado: "pendente" | "sincronizado" | "erro" | "cancelado";
  operacao_id: string | null;
  reservado_ate: string | null;
  updated_at: string;
};
type TabelaCompromissos = Database["public"]["Tables"]["compromissos"];
export type BancoAgenda = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables" | "Functions"> & {
    Tables: Omit<Database["public"]["Tables"], "compromissos"> & {
      compromissos: Omit<TabelaCompromissos, "Row" | "Insert" | "Update"> & {
        Row: TabelaCompromissos["Row"] & { participantes: string[] };
        Insert: TabelaCompromissos["Insert"] & { participantes?: string[] };
        Update: TabelaCompromissos["Update"] & { participantes?: string[] };
      };
      agenda_google_vinculos: {
        Row: VinculoGoogle;
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Functions: Omit<
      Database["public"]["Functions"],
      | "agenda_google_preparar"
      | "agenda_google_preparar_com_participantes"
      | "agenda_google_finalizar"
    > & {
      agenda_google_preparar: {
        Args: { p_id: string; p_dados: Json; p_google_id: string | null; p_etag: string | null };
        Returns: Json;
      };
      agenda_google_preparar_com_participantes: {
        Args: {
          p_id: string;
          p_dados: Json;
          p_google_id: string | null;
          p_etag: string | null;
          p_participantes: string[];
        };
        Returns: Json;
      };
      agenda_google_finalizar: {
        Args: {
          p_id: string;
          p_operacao: string;
          p_estado: string;
          p_etag: string | null;
          p_evento: Json | null;
        };
        Returns: boolean;
      };
    };
  };
};
export type ClienteAgenda = SupabaseClient<BancoAgenda>;
export const dadosCompromissoSchema = z
  .object({
    titulo: z.string().trim().min(1).max(250),
    tipo: z.enum(["audiencia", "reuniao", "atendimento", "diligencia", "prazo", "outro"]),
    descricao: z.string().max(10000),
    inicio_data: z.string(),
    inicio_hora: z.string(),
    fim_data: z.string(),
    fim_hora: z.string(),
    dia_inteiro: z.boolean(),
    local: z.string().max(500),
    link: z.string().max(2048),
    processo_id: z.string(),
    cliente_id: z.string(),
    responsavel_id: z.string(),
    status: z.enum(["agendado", "realizado", "cancelado"]),
    lembrete_minutos: z.union([
      z.literal(0),
      z.literal(15),
      z.literal(30),
      z.literal(60),
      z.literal(1440),
    ]),
  })
  .strict()
  .superRefine((v, ctx) => {
    const erro = validarCompromisso(v);
    if (erro) ctx.addIssue({ code: z.ZodIssueCode.custom, message: erro });
    for (const k of ["processo_id", "cliente_id", "responsavel_id"] as const)
      if (v[k] && !z.string().uuid().safeParse(v[k]).success)
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Vínculo inválido" });
  });
export const salvarUnificadoSchema = z
  .object({
    id: z.string().uuid(),
    dados: dadosCompromissoSchema,
    participantes: z.array(z.string().uuid()).max(100).optional(),
    googleId: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,1024}$/)
      .optional(),
    etag: z.string().max(1000).optional(),
  })
  .strict();
export type SalvarUnificado = Omit<z.infer<typeof salvarUnificadoSchema>, "dados"> & {
  dados: FormCompromisso;
};
export type ResultadoGravacao =
  | { ok: true; id: string; googleId: string; mensagem: string }
  | { ok: false; mensagem: string; codigo: string };
export function linhaCompromisso(v: FormCompromisso) {
  return {
    ...v,
    descricao: v.descricao.trim() || null,
    local: v.local.trim() || null,
    link: v.link.trim() || null,
    inicio_hora: v.dia_inteiro ? null : v.inicio_hora,
    fim_hora: v.dia_inteiro ? null : v.fim_hora,
    processo_id: v.processo_id || null,
    cliente_id: v.cliente_id || null,
    responsavel_id: v.responsavel_id || null,
  };
}
export function compromissoDoGoogle(e: EventoGoogle, c?: Compromisso): Compromisso {
  return {
    ...(c ?? {}),
    id: c?.id ?? crypto.randomUUID(),
    titulo: e.titulo,
    tipo: c?.tipo ?? "outro",
    descricao: e.descricao,
    inicio_data: e.inicio_data,
    inicio_hora: e.inicio_hora,
    fim_data: e.fim_data,
    fim_hora: e.fim_hora,
    dia_inteiro: e.dia_inteiro,
    local: e.local || null,
    link: e.reuniao,
    processo_id: c?.processo_id ?? null,
    cliente_id: c?.cliente_id ?? null,
    responsavel_id: c?.responsavel_id ?? null,
    prazo_id: c?.prazo_id ?? null,
    status: c?.status === "realizado" ? "realizado" : "agendado",
    lembrete_minutos: c?.lembrete_minutos ?? 30,
    created_by: c?.created_by ?? null,
    created_at: c?.created_at ?? "",
    updated_by: c?.updated_by ?? null,
    updated_at: c?.updated_at ?? "",
    clientes: c?.clientes ?? null,
    processos: c?.processos ?? null,
    profiles: c?.profiles ?? null,
  };
}
export function pendentesNoPeriodo(
  compromissos: Compromisso[],
  vinculos: VinculoGoogle[],
  eventos: EventoGoogle[],
  dias: string[],
) {
  const porId = new Map(vinculos.map((v) => [v.compromisso_id, v]));
  const ids = new Set(eventos.map((e) => e.id));
  return compromissos.filter((c) => {
    const v = porId.get(c.id);
    return (
      (c.status !== "cancelado" || (v && ["pendente", "erro"].includes(v.estado))) &&
      (!v || (v.estado !== "cancelado" && v.estado !== "sincronizado" && !ids.has(v.evento_id))) &&
      dias.some((d) =>
        eventoGoogleNoDia(
          {
            ...c,
            id: c.id,
            reuniao: c.link,
            status: "confirmed",
            link: null,
            descricao: c.descricao ?? "",
            local: c.local ?? "",
          },
          d,
        ),
      )
    );
  });
}
