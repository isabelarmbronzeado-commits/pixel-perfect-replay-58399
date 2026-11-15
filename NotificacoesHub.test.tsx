import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { NotificacoesHub } from "./NotificacoesHub";
import type { NotificacaoHub } from "@/lib/acesso-privado";

const { rpc, from, navigate } = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, from } }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
afterEach(cleanup);

it("mostra o contador e abre o registro de cada aviso, marcando a leitura da conta atual", async () => {
  const avisos: NotificacaoHub[] = [
    {
      id: "aviso-processo",
      processo_id: "processo-a",
      compromisso_id: null,
      titulo: "Processo da equipe",
      autor_nome: "Pessoa A",
      criada_em: "2026-11-15T14:00:00Z",
      lida_em: null,
      nao_lidas: 2,
    },
    {
      id: "aviso-evento",
      processo_id: null,
      compromisso_id: "evento-b",
      titulo: "Reunião da equipe",
      autor_nome: "Pessoa A",
      criada_em: "2026-11-15T13:00:00Z",
      lida_em: null,
      nao_lidas: 2,
    },
  ];
  rpc.mockImplementation(async () => ({
    data: avisos.map((aviso) => ({
      ...aviso,
      nao_lidas: avisos.filter((a) => !a.lida_em).length,
    })),
    error: null,
  }));
  const ler = vi.fn(async (_campo: string, id: string) => {
    avisos.find((aviso) => aviso.id === id)!.lida_em = "2026-11-15T15:00:00Z";
    return { error: null };
  });
  const filtrarDestinatario = vi.fn(() => ({ is: () => ({ eq: ler }) }));
  from.mockReturnValue({ update: () => ({ eq: filtrarDestinatario }) });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <NotificacoesHub usuarioId="pessoa-b" />
    </QueryClientProvider>,
  );

  fireEvent.click(await screen.findByRole("button", { name: "Notificações (2 não lidas)" }));
  fireEvent.click(await screen.findByRole("button", { name: /Processo da equipe/ }));
  await waitFor(() =>
    expect(navigate).toHaveBeenLastCalledWith({
      to: "/processos",
      search: { processo: "processo-a" },
    }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Notificações (1 não lida)" }));
  fireEvent.click(await screen.findByRole("button", { name: /Reunião da equipe/ }));
  await waitFor(() =>
    expect(navigate).toHaveBeenLastCalledWith({
      to: "/agenda",
      search: { compromisso: "evento-b" },
    }),
  );
  expect(filtrarDestinatario).toHaveBeenCalledWith("destinatario_id", "pessoa-b");
  expect(ler.mock.calls).toEqual([
    ["id", "aviso-processo"],
    ["id", "aviso-evento"],
  ]);
  expect(await screen.findByRole("button", { name: "Notificações" })).toBeVisible();
});
