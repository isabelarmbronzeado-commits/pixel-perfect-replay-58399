vi.mock("@/hooks/use-acesso", () => ({
  useAcesso: () => ({ data: { id: "dono", google: true }, isError: false, isPending: false }),
}));
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrazosWorkspace } from "./PrazosWorkspace";
import type { Prazo } from "@/lib/prazos";
const mock = vi.hoisted(() => ({
  dados: [] as Prazo[],
  erro: false,
  mutate: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock("@/hooks/use-prazos", () => ({
  usePrazos: () => ({
    data: mock.dados,
    isPending: false,
    isError: mock.erro,
    error: { code: "PGRST205" },
    refetch: mock.refetch,
  }),
  useRelogioSP: () => ({ dia: "2026-11-03", hora: "12:00:00" }),
  useStatusPrazo: () => ({ mutate: mock.mutate, isPending: false }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: async () => ({ data: [], error: null }),
    from: () => ({ select: async () => ({ data: [], error: null }) }),
  },
}));
vi.mock("./PrazoEditor", () => ({ PrazoEditor: () => <div>Editor aberto</div> }));
afterEach(cleanup);
beforeEach(() => {
  mock.erro = false;
  mock.mutate.mockReset();
  mock.dados = [
    {
      id: "aberto",
      proprietario_id: "dono",
      titulo: "Preparar atendimento",
      tipo: "tarefa",
      status: "pendente",
      data_vencimento: "2026-11-02",
      hora_vencimento: null,
      prioridade: "alta",
      processo_id: null,
      responsavel_id: null,
      descricao: null,
      lembrete_dias: 3,
      concluido_em: null,
      concluido_por: null,
      created_at: "",
      created_by: null,
      updated_at: "",
      updated_by: null,
      processos: null,
      profiles: null,
    },
    {
      id: "feito",
      titulo: "Revisão já realizada",
      tipo: "tarefa",
      status: "concluido",
      data_vencimento: "2026-11-01",
      hora_vencimento: null,
      prioridade: "normal",
      processo_id: null,
      responsavel_id: null,
      descricao: null,
      lembrete_dias: 3,
      concluido_em: null,
      concluido_por: null,
      created_at: "",
      created_by: null,
      updated_at: "",
      updated_by: null,
      processos: null,
      profiles: null,
    },
  ];
});
function abrir() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PrazosWorkspace />
    </QueryClientProvider>,
  );
}
describe("Controle de prazos", () => {
  it("mostra pendências vencidas, permite concluir e consultar concluídos", () => {
    abrir();
    expect(screen.getByText("Preparar atendimento")).toBeInTheDocument();
    expect(screen.getByText(/02\/11\/2026.*Vencido/)).toBeInTheDocument();
    expect(screen.queryByText("Revisão já realizada")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Concluir"));
    expect(mock.mutate).toHaveBeenCalledWith({
      id: "aberto",
      status: "concluido",
    });
    fireEvent.change(screen.getByLabelText("Filtrar status"), { target: { value: "concluido" } });
    expect(screen.getByText("Revisão já realizada")).toBeInTheDocument();
    expect(screen.queryByText("Preparar atendimento")).not.toBeInTheDocument();
  });
  it("não confunde banco sem atualização com uma lista sem pendências", () => {
    mock.erro = true;
    abrir();
    expect(screen.getByRole("alert")).toHaveTextContent("0007_prazos_tarefas.sql");
    expect(screen.queryByText("Nenhum registro nesta seleção")).not.toBeInTheDocument();
  });
});
