import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  salvarUnificadoSchema,
  type SalvarUnificado,
  type ClienteAgenda,
} from "./agenda-unificada";
export const salvarAgendaUnificada = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SalvarUnificado) => salvarUnificadoSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { gravarAgendaUnificada } = await import("./agenda-unificada.server");
    return gravarAgendaUnificada(data, {
      banco: context.supabase as unknown as ClienteAgenda,
      userId: context.userId,
      env: process.env,
      fetcher: fetch,
    });
  });
export const enviarCompromissoGoogle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).strict())
  .handler(async ({ data, context }) => {
    const { publicarCompromisso } = await import("./agenda-unificada.server");
    return publicarCompromisso(data.id, {
      banco: context.supabase as unknown as ClienteAgenda,
      userId: context.userId,
      env: process.env,
      fetcher: fetch,
    });
  });
