import { renderHook, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { useGoogleAgenda } from "./use-google-agenda";
const m = vi.hoisted(() => ({ google: false, consultar: vi.fn() }));
vi.mock("./use-acesso", () => ({
  useAcesso: () => ({ data: { id: "perfil", google: m.google } }),
}));
vi.mock("@/lib/google-calendar.functions", () => ({ consultarAgendaGoogle: m.consultar }));
afterEach(cleanup);
beforeEach(() => {
  m.google = false;
  m.consultar
    .mockReset()
    .mockResolvedValue({ ok: true, eventos: [], consultadoEm: "2026-11-07T10:00:00Z" });
});
function abrir() {
  return renderHook(() => useGoogleAgenda({ inicio: "2026-11-01", fim: "2026-12-01" }), {
    wrapper: ({ children }) => (
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        {children}
      </QueryClientProvider>
    ),
  });
}
describe("Conexão Google individual", () => {
  it("não chama a conexão para contas de agenda manual", async () => {
    const r = abrir();
    await waitFor(() => expect(r.result.current.isSuccess).toBe(true));
    expect(m.consultar).not.toHaveBeenCalled();
    expect(r.result.current.data).toMatchObject({ ok: true, eventos: [] });
  });
  it("mantém a consulta autorizada para a proprietária", async () => {
    m.google = true;
    const r = abrir();
    await waitFor(() => expect(r.result.current.isSuccess).toBe(true));
    expect(m.consultar).toHaveBeenCalledWith({ data: { inicio: "2026-11-01", fim: "2026-12-01" } });
  });
});
