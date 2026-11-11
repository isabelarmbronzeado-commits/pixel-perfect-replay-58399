import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/cron/agenda-notificacoes")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const negado = await authenticateCronRequest(request);
        if (negado) return negado;
        const { enviarLembretesAgenda } = await import("@/lib/agenda-push.server");
        return enviarLembretesAgenda();
      },
    },
  },
});