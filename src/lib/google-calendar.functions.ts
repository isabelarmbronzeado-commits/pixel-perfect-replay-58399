import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { periodoGoogleSchema } from "./google-calendar";

export const consultarAgendaGoogle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(periodoGoogleSchema)
  .handler(async ({ data, context }) => {
    const { carregarAgendaJuridica } = await import("./google-calendar.server");
    return carregarAgendaJuridica(data, {
      verificarMembro: async () => {
        const { data: ativo, error } = await context.supabase.rpc("is_active_member", {
          _user_id: context.userId,
        });
        return !error && ativo === true;
      },
      env: process.env,
      fetcher: fetch,
    });
  });
