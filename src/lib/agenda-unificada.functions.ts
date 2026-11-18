import { bancoPrivado } from "./acesso-privado";
import { linhaCompromisso } from "./agenda-unificada";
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
    const { data: google, error: eg } = await bancoPrivado(context.supabase).rpc(
      "hub_google_permitido",
    );
    if (eg)
      return {
        ok: false as const,
        codigo: "ACESSO_NEGADO",
        mensagem: "Não foi possível conferir as permissões da agenda.",
      };
    const banco = context.supabase as unknown as ClienteAgenda;
    if (!google) {
      if (data.googleId || data.etag)
        return {
          ok: false as const,
          codigo: "ACESSO_NEGADO",
          mensagem: "Sua agenda é manual; a conexão Google é exclusiva da proprietária.",
        };
      const { error } = await banco
        .from("compromissos")
        .upsert(
          {
            id: data.id,
            ...linhaCompromisso(data.dados),
            ...(data.participantes !== undefined ? { participantes: data.participantes } : {}),
          },
          { onConflict: "id" },
        )
        .select("id")
        .single();
      return error
        ? {
            ok: false as const,
            codigo: error.code,
            mensagem:
              "Não foi possível salvar. Confira sua sessão e se o registro pertence a você.",
          }
        : {
            ok: true as const,
            id: data.id,
            googleId: "",
            mensagem: "Compromisso salvo na sua agenda do hub.",
          };
    }
    const { gravarAgendaUnificada } = await import("./agenda-unificada.server");
    return gravarAgendaUnificada(data, {
      banco,
      userId: context.userId,
      env: process.env,
      fetcher: (entrada, opcoes) => fetch(entrada, opcoes),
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
      fetcher: (entrada, opcoes) => fetch(entrada, opcoes),
    });
  });
