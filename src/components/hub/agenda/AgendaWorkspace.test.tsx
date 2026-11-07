vi.mock("@/hooks/use-acesso", () => ({
  useAcesso: () => ({ data: { id: "dono", google: true }, isError: false, isPending: false }),
}));
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";

import { AgendaResumo } from "./AgendaResumo";
import type { Compromisso } from "@/lib/agenda";
const mock = vi.hoisted(() => ({
  dados: [] as Compromisso[],
  erro: false,
  erroGoogle: false,
  refetch: vi.fn(),
}));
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
vi.mock("@/hooks/use-vinculos-google", () => ({
  useVinculosGoogle: () => ({ data: [], isError: false }),
}));
vi.mock("@/hooks/use-google-agenda", () => ({
  useGoogleAgenda: () => ({
    isPending: false,
    isError: mock.erroGoogle,
    refetch: mock.refetch,
    data: {
      ok: true,
      eventos: [
        {
          id: "google",
          titulo: "Evento no Google",
          inicio_data: "2026-11-03",
          inicio_hora: "14:00:00",
        },
      ],
    },
  }),
}));
afterEach(cleanup);
beforeEach(() => {
  mock.erro = false;
  mock.erroGoogle = false;
  mock.dados = [
    {
      id: "um",
      proprietario_id: "dono",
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
function abrir(ui = <AgendaResumo />) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>,
  );
}
describe("Resumo da agenda unificada", () => {
  it("mostra os eventos do Google e os registros ainda pendentes sem listar cancelados", () => {
    abrir();
    expect(screen.getByText("Compromissos de hoje (2)")).toBeInTheDocument();
    expect(screen.getByText(/Evento no Google/)).toBeInTheDocument();
    expect(screen.getByText("Audiência de instrução")).toBeInTheDocument();
    expect(screen.getByText("Pendente de envio ao Google")).toBeInTheDocument();
    expect(screen.queryByText("Reunião cancelada")).not.toBeInTheDocument();
  });
  it("não apresenta falha do Google como agenda livre", () => {
    mock.erroGoogle = true;
    abrir();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum compromisso/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Atualizar agenda" }));
    expect(mock.refetch).toHaveBeenCalled();
  });
  it("avisa se não for possível conferir os pendentes locais", () => {
    mock.erro = true;
    abrir();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "pendentes do hub não puderam ser conferidos",
    );
    expect(screen.getByText(/Evento no Google/)).toBeInTheDocument();
  });
});
