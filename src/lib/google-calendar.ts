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
  etag?: string;
  recorrente?: boolean;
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
const quando = z.object({
  date: z.string().optional(),
  dateTime: z.string().optional(),
  timeZone: z.string().optional(),
});
export const eventoGoogleSchema = z.object({
  etag: z.string().optional(),
  recurringEventId: z.string().optional(),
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
export const paginaGoogleSchema = z
  .object({
    kind: z.literal("calendar#events").optional(),
    items: z.array(eventoGoogleSchema).optional(),
    nextPageToken: z.string().optional(),
  })
  .refine(
    (p) => p.kind === "calendar#events" || Array.isArray(p.items),
    "Não é uma lista de eventos",
  )
  .transform((p) => ({ ...p, items: p.items ?? [] }));

// A API permite dateTime sem offset quando timeZone foi informado explicitamente.
function instanteGoogle(momento: z.infer<typeof quando>) {
  const valor = momento.dateTime;
  if (
    !valor ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/.test(valor)
  )
    throw new Error("Data/hora inválida");
  if (/(?:Z|[+-]\d{2}:\d{2})$/.test(valor)) {
    const n = Date.parse(valor);
    if (!Number.isFinite(n)) throw new Error("Data/hora inválida");
    return n;
  }
  if (!momento.timeZone) throw new Error("Fuso ausente");
  const formato = new Intl.DateTimeFormat("en-CA", {
    timeZone: momento.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const desejado = Date.parse(valor + "Z");
  if (!Number.isFinite(desejado)) throw new Error("Data/hora inválida");
  let n = desejado;
  for (let i = 0; i < 4; i++) {
    const p = Object.fromEntries(formato.formatToParts(new Date(n)).map((v) => [v.type, v.value]));
    const local = Date.parse(
      `${p["year"]}-${p["month"]}-${p["day"]}T${p["hour"]}:${p["minute"]}:${p["second"]}Z`,
    );
    const ajuste = desejado - local;
    if (ajuste === 0) return n;
    n += ajuste;
  }
  throw new Error("Horário não corresponde ao fuso");
}
export const urlHttps = (valor: string | undefined) => {
  try {
    const u = new URL(valor ?? "");
    return u.protocol === "https:" && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
};
export function normalizarEventoGoogle(e: z.infer<typeof eventoGoogleSchema>): EventoGoogle | null {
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
    const start = instanteGoogle(e.start),
      end = instanteGoogle(e.end);
    if (end < start) throw new Error("Horário final anterior ao inicial");
    const a = relogioSP(new Date(start)),
      b = relogioSP(new Date(end));
    inicio_data = a.dia;
    inicio_hora = a.hora;
    fim_data = b.dia;
    fim_hora = b.hora;
  }
  const audiencia = (e.description ?? "").match(
    /(?:^|\n)Link da audiência: (https?:\/\/[^\s<>]+)\s*$/,
  )?.[1];
  const link = urlHttps(e.htmlLink);
  return {
    id: e.id,
    ...(e.etag ? { etag: e.etag } : {}),
    ...(e.recurringEventId ? { recorrente: true } : {}),
    titulo: e.summary?.trim() || "(Sem título)",
    descricao: (e.description ?? "")
      .replace(/(?:^|\n)Link da audiência: https?:\/\/[^\s<>]+\s*$/, "")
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
    reuniao:
      audiencia && /^http:\/\//.test(audiencia)
        ? audiencia
        : urlHttps(
            audiencia ??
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
