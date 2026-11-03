import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { AgendaWorkspace } from "./AgendaWorkspace";
import { AgendaResumo } from "./AgendaResumo";
import type { Compromisso } from "@/lib/agenda";
const mock = vi.hoisted(() => ({ dados: [] as Compromisso[], erro: false, refetch: vi.fn() }));
vi.mock("@/hooks/use-agenda", () => ({
  useAgenda: () => ({
    data: mock.dados,
    isPending: false,
    isError: mock.erro,
    error: { code: "42P01" },
    refetch: mock.refetch,
  }),
}));
vi.mock("@/hooks/use-prazos", () => ({
  useRelogioSP: () => ({ dia: "2026-11-03", hora: "08:30:00" }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("./CompromissoEditor", () => ({ CompromissoEditor: () => <div>Editor aberto</div> }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
afterEach(cleanup);
beforeEach(() => {
  mock.erro = false;
  mock.dados = [
    {
      id: "um",
      titulo: "Audiência de instrução",
      tipo: "audiencia",
      inicio_data: "2026-11-03",
      inicio_hora: "09:00:00",
      fim_data: "2026-11-03",
      fim_hora: "10:00:00",
      dia_inteiro: false,
      status: "agendado",
      lembrete_minutos: 30,
      local: "Fórum",
      profiles: null,
      clientes: null,
      processos: null,
    },
    {
      id: "dois",
      titulo: "Reunião cancelada",
      tipo: "reuniao",
      inicio_data: "2026-11-03",
      fim_data: "2026-11-03",
      dia_inteiro: true,
      status: "cancelado",
      profiles: null,
      clientes: null,
      processos: null,
    },
  ] as Compromisso[];
});
function abrir(ui = <AgendaWorkspace />) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>,
  );
}
describe("Agenda do escritório", () => {
  it("alterna mês e dia, filtra por status e abre o editor", () => {
    abrir();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("Reunião cancelada")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dia" }));
    expect(screen.getByText("Audiência de instrução")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Filtrar status da agenda"), {
      target: { value: "cancelado" },
    });
    expect(screen.getByText("Reunião cancelada")).toBeInTheDocument();
    expect(screen.queryByText("Audiência de instrução")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(screen.getByText("Editor aberto")).toBeInTheDocument();
  });
  it("não apresenta falha no banco como agenda livre", () => {
    mock.erro = true;
    abrir();
    expect(screen.getByRole("alert")).toHaveTextContent("0009_agenda.sql");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(mock.refetch).toHaveBeenCalled();
  });
  it("resume no painel apenas os compromissos agendados de hoje", () => {
    abrir(<AgendaResumo />);
    expect(screen.getByText("Compromissos de hoje (1)")).toBeInTheDocument();
    expect(screen.getByText(/09:00 · Audiência/)).toBeInTheDocument();
    expect(screen.queryByText("Reunião cancelada")).not.toBeInTheDocument();
    expect(screen.getByText("Lembrete ativo")).toBeInTheDocument();
  });
});
