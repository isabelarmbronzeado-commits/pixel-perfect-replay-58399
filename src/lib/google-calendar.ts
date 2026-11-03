import { z } from "zod";
import { dataValida } from "@/lib/financeiro";
import { relogioSP, somarDias } from "@/lib/prazos";

export const periodoGoogleSchema = z
  .object({
    inicio: z.string().refine(dataValida, "Data inicial inválida"),
    fim: z.string().refine(dataValida, "Data final inválida"),
  })
  .strict()
  .refine(
    (p) =>
      p.fim > p.inicio &&
      Date.parse(`${p.fim}T12:00:00Z`) - Date.parse(`${p.inicio}T12:00:00Z`) <= 45 * 86400000,
    "Selecione um período de até 45 dias",
  );
export type PeriodoGoogle = z.infer<typeof periodoGoogleSchema>;
export type EventoGoogle = {
  id: string;
  titulo: string;
  descricao: string;
  local: string;
  inicio_data: string;
  inicio_hora: string | null;
  fim_data: string;
  fim_hora: string | null;
  dia_inteiro: boolean;
  status: "confirmed" | "tentative";
  link: string | null;
  reuniao: string | null;
};
export type ResultadoGoogle =
  | { ok: true; eventos: EventoGoogle[]; consultadoEm: string }
  | { ok: false; codigo: string; mensagem: string };
const quando = z.object({ date: z.string().optional(), dateTime: z.string().optional() });
const eventoSchema = z.object({
  id: z.string(),
  status: z.string().optional(),
  summary: z.string().optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  htmlLink: z.string().optional(),
  hangoutLink: z.string().optional(),
  start: quando.optional(),
  end: quando.optional(),
  conferenceData: z
    .object({
      entryPoints: z
        .array(z.object({ entryPointType: z.string().optional(), uri: z.string().optional() }))
        .optional(),
    })
    .optional(),
});
export const paginaGoogleSchema = z.object({
  kind: z.literal("calendar#events"),
  items: z.array(eventoSchema).default([]),
  nextPageToken: z.string().optional(),
});
export const urlHttps = (valor: string | undefined) => {
  try {
    const u = new URL(valor ?? "");
    return u.protocol === "https:" && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
};
export function normalizarEventoGoogle(e: z.infer<typeof eventoSchema>): EventoGoogle | null {
  if (e.status === "cancelled") return null;
  if (!e.start || !e.end) throw new Error("Evento sem intervalo");
  let inicio_data: string,
    fim_data: string,
    inicio_hora: string | null = null,
    fim_hora: string | null = null;
  const dia_inteiro = !!e.start.date;
  if (dia_inteiro) {
    if (
      !e.start.date ||
      !e.end.date ||
      !dataValida(e.start.date) ||
      !dataValida(e.end.date) ||
      e.end.date <= e.start.date
    )
      throw new Error("Intervalo inválido");
    inicio_data = e.start.date;
    fim_data = somarDias(e.end.date, -1);
  } else {
    const start = e.start.dateTime,
      end = e.end.dateTime;
    const iso = /T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
    if (
      !start ||
      !end ||
      !iso.test(start) ||
      !iso.test(end) ||
      !Number.isFinite(Date.parse(start)) ||
      !Number.isFinite(Date.parse(end)) ||
      Date.parse(end) <= Date.parse(start)
    )
      throw new Error("Horário inválido");
    const a = relogioSP(new Date(start)),
      b = relogioSP(new Date(end));
    inicio_data = a.dia;
    inicio_hora = a.hora;
    fim_data = b.dia;
    fim_hora = b.hora;
  }
  const link = urlHttps(e.htmlLink);
  return {
    id: e.id,
    titulo: e.summary?.trim() || "(Sem título)",
    descricao: (e.description ?? "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div)>/gi, "\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .trim(),
    local: e.location ?? "",
    inicio_data,
    inicio_hora,
    fim_data,
    fim_hora,
    dia_inteiro,
    status: e.status === "tentative" ? "tentative" : "confirmed",
    link:
      link && ["calendar.google.com", "www.google.com"].includes(new URL(link).hostname)
        ? link
        : null,
    reuniao: urlHttps(
      e.hangoutLink ??
        e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri,
    ),
  };
}
export function eventoGoogleNoDia(e: EventoGoogle, dia: string) {
  return (
    e.inicio_data <= dia &&
    e.fim_data >= dia &&
    !(e.fim_data === dia && e.inicio_data < dia && !e.dia_inteiro && e.fim_hora === "00:00:00")
  );
}
export function ordenarEventosGoogle(a: EventoGoogle, b: EventoGoogle) {
  return (
    a.inicio_data.localeCompare(b.inicio_data) ||
    Number(b.dia_inteiro) - Number(a.dia_inteiro) ||
    (a.inicio_hora ?? "").localeCompare(b.inicio_hora ?? "") ||
    a.id.localeCompare(b.id)
  );
}
