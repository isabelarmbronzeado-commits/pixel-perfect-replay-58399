import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProcessoEditor } from "./ProcessoEditor";
vi.mock("@/hooks/use-prazos", () => ({ usePrazos: () => ({ data: [] }) }));
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ data: { profile: { id: "advogada" } } }),
}));
vi.mock("@/hooks/use-processos", () => ({
  useOpcoesProcesso: () => ({
    isPending: false,
    isError: false,
    data: {
      clientes: [{ id: "cliente", nome: "Cliente de teste" }],
      pessoas: [
        { id: "colega-1", nome_completo: "Colega Um", email: "", ativo: true },
        { id: "colega-2", nome_completo: "Colega Dois", email: "", ativo: true },
        {
          id: "advogada",
          nome_completo: "Advogada de teste",
          email: "teste@example.com",
          ativo: true,
        },
      ],
    },
  }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
afterEach(cleanup);
beforeEach(() => rpc.mockReset());
function abrir() {
  const onSaved = vi.fn();
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <ProcessoEditor processo={null} onClose={vi.fn()} onSaved={onSaved} />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("Título / identificação interna *"), {
    target: { value: "Processo fictício" },
  });
  return onSaved;
}
describe("Cadastro de processo", () => {
  it("envia os dois participantes no mesmo salvamento do processo e dos clientes", async () => {
    const onSaved = abrir();
    fireEvent.click(screen.getByLabelText("Cliente de teste"));
    fireEvent.click(screen.getByLabelText("Colega Um"));
    fireEvent.click(screen.getByLabelText("Colega Dois"));
    rpc.mockResolvedValueOnce({ data: "compartilhado", error: null });
    fireEvent.click(screen.getByText("Salvar processo"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("compartilhado"));
    expect(rpc).toHaveBeenCalledWith(
      "salvar_processo_compartilhado",
      expect.objectContaining({
        p_participantes: ["colega-1", "colega-2"],
        p_clientes: ["cliente"],
      }),
    );
  });
  it("não grava sem cliente e salva os vínculos na mesma operação", async () => {
    const onSaved = abrir();
    fireEvent.click(screen.getByText("Salvar processo"));
    expect(screen.getByRole("alert")).toHaveTextContent("Selecione pelo menos um cliente");
    expect(rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Cliente de teste"));
    rpc.mockResolvedValueOnce({ data: "novo-id", error: null });
    fireEvent.click(screen.getByText("Salvar processo"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("novo-id"));
    expect(rpc).toHaveBeenCalledWith(
      "salvar_processo_compartilhado",
      expect.objectContaining({
        p_id: null,
        p_clientes: ["cliente"],
        p_dados: expect.objectContaining({ titulo: "Processo fictício" }),
      }),
    );
  });
  it("mantém o formulário e os dados se a função do banco ainda não estiver instalada", async () => {
    const onSaved = abrir();
    fireEvent.click(screen.getByLabelText("Cliente de teste"));
    rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST202" } });
    fireEvent.click(screen.getByText("Salvar processo"));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Falta instalar"));
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Título / identificação interna *")).toHaveValue(
      "Processo fictício",
    );
  });
});
