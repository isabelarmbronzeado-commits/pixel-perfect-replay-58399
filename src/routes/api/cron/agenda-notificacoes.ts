import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/cron/agenda-notificacoes")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
        const negado = await authenticateCronRequest(request);
        if (negado) return negado;
        const { enviarLembretesAgenda } = await import("@/lib/agenda-push.server");
        return enviarLembretesAgenda();
      },
    },
  },
});
