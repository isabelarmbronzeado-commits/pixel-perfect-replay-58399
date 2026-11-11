import { describe, expect, it, vi } from "vitest";

const { autenticar, enviar } = vi.hoisted(() => ({
  autenticar: vi.fn(),
  enviar: vi.fn(),
}));
vi.mock("@/integrations/supabase/cron-auth", () => ({ authenticateCronRequest: autenticar }));
vi.mock("@/lib/agenda-push.server", () => ({ enviarLembretesAgenda: enviar }));
import { Route } from "@/routes/api/public/cron/agenda-notificacoes";

describe("Callback gerenciado dos lembretes", () => {
  it("bloqueia solicitações sem autenticação antes de enviar lembretes", async () => {
    enviar.mockClear();
    autenticar.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    const handlers = Route.options.server?.handlers;
    if (!handlers || typeof handlers === "function") throw new Error("Handlers ausentes");
    const post = handlers.POST;
    if (typeof post !== "function") throw new Error("POST ausente");
    const resultado = await post({ request: new Request("https://example.test/api/public/cron/agenda-notificacoes", { method: "POST" }) } as Parameters<typeof post>[0]);
    if (!(resultado instanceof Response)) throw new Error("Resposta ausente");
    expect(resultado.status).toBe(401);
    expect(enviar).not.toHaveBeenCalled();
  });

  it("executa a rotina existente após autenticação de cron", async () => {
    autenticar.mockResolvedValue(null);
    enviar.mockResolvedValue(Response.json({ verificados: 0, falhas: 0 }));
    const handlers = Route.options.server?.handlers;
    if (!handlers || typeof handlers === "function") throw new Error("Handlers ausentes");
    const post = handlers.POST;
    if (typeof post !== "function") throw new Error("POST ausente");
    const resultado = await post({ request: new Request("https://example.test/api/public/cron/agenda-notificacoes", { method: "POST", body: "{}" }) } as Parameters<typeof post>[0]);
    if (!(resultado instanceof Response)) throw new Error("Resposta ausente");
    expect(resultado.status).toBe(200);
    expect(enviar).toHaveBeenCalledTimes(1);
  });
});