import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { bancoAgendaPush, urlPush } from "./agenda-push";

const endpoint = z
  .string()
  .max(2048)
  .refine((e) => !!urlPush(e));
const inscricao = z.object({
  endpoint,
  p256dh: z.string().regex(/^[\w-]{87}$/),
  segredo: z.string().regex(/^[\w-]{22}$/),
});

export const consultarAgendaPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ endpoint: endpoint.optional() }))
  .handler(async ({ data, context }) => {
    const { configuracaoPush } = await import("./agenda-push.server");
    const conf = configuracaoPush();
    if (!conf) return { chave: null, operacional: false, ativo: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const banco = bancoAgendaPush(supabaseAdmin);
    const [ciclo, dispositivo] = await Promise.all([
      banco.rpc("agenda_push_operacional", {}),
      data.endpoint
        ? banco.rpc("agenda_push_situacao", {
            p_usuario: context.userId,
            p_endpoint: data.endpoint,
            p_remover: false,
          })
        : null,
    ]);
    if (ciclo.error || dispositivo?.error) {
      throw new Error("Não foi possível consultar as notificações.");
    }
    return {
      chave: conf.publica,
      operacional: ciclo.data === true,
      ativo: dispositivo?.data === true,
    };
  });

export const ativarAgendaPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(inscricao)
  .handler(async ({ data, context }) => {
    const { configuracaoPush, validarChaveDispositivo } = await import("./agenda-push.server");
    if (!configuracaoPush() || !(await validarChaveDispositivo(data.p256dh))) {
      throw new Error("O dispositivo não pôde ser ativado.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ok, error } = await bancoAgendaPush(supabaseAdmin).rpc("agenda_push_inscrever", {
      p_usuario: context.userId,
      p_endpoint: data.endpoint,
      p_p256dh: data.p256dh,
      p_segredo: data.segredo,
    });
    if (error || !ok) throw new Error("Não foi possível ativar as notificações neste dispositivo.");
  });

export const desativarAgendaPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ endpoint }))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await bancoAgendaPush(supabaseAdmin).rpc("agenda_push_situacao", {
      p_usuario: context.userId,
      p_endpoint: data.endpoint,
      p_remover: true,
    });
    if (error) throw new Error("Não foi possível desativar as notificações no Hub.");
  });
