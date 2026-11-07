import type { Compromisso } from "@/lib/agenda";
vi.mock("@/hooks/use-acesso", () => ({
  useAcesso: () => ({
    data: { id: "dono", google: mock.google },
    isError: false,
    isPending: false,
  }),
}));
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("@/hooks/use-agenda", () => ({
  useAgenda: () => ({ data: mock.locais, isError: false, isPending: false }),
}));
vi.mock("@/hooks/use-vinculos-google", () => ({
  useVinculosGoogle: () => ({ data: [], isError: false, isPending: false }),
}));
vi.mock("@/lib/agenda-unificada.functions", () => ({
  salvarAgendaUnificada: vi.fn(),
  enviarCompromissoGoogle: vi.fn(),
}));
vi.mock("./CompromissoEditor", () => ({
  CompromissoEditor: () => <div>Formulário de edição</div>,
}));
vi.mock("./ObservacoesEventoGoogle", () => ({
  ObservacoesEventoGoogle: () => <div>Observações internas</div>,
}));
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { GoogleAgendaPanel } from "./GoogleAgendaPanel";
import type { ResultadoGoogle } from "@/lib/google-calendar";
const mock = vi.hoisted(() => ({
  google: true,
  locais: [] as Compromisso[],
  resultado: undefined as ResultadoGoogle | undefined,
  pendente: false,
  erro: false,
  refetch: vi.fn(),
}));
vi.mock("@/hooks/use-google-agenda", () => ({
  useGoogleAgenda: () => ({
    data: mock.resultado,
    isPending: mock.pendente,
    isFetching: mock.pendente,
    isError: mock.erro,
    refetch: mock.refetch,
  }),
}));
vi.mock("@/hooks/use-prazos", () => ({
  useRelogioSP: () => ({ dia: "2026-11-03", hora: "12:00:00" }),
}));
afterEach(cleanup);
beforeEach(() => {
  mock.google = true;
  mock.locais = [];
  mock.pendente = false;
  mock.erro = false;
  mock.refetch.mockReset();
  mock.resultado = {
    ok: true,
    consultadoEm: "2026-11-03T15:00:00Z",
    eventos: [
      {
        id: "google",
        titulo: "Audiência de teste",
        descricao: "Levar documentos",
        local: "Fórum",
        inicio_data: "2026-11-03",
        inicio_hora: "14:00:00",
        fim_data: "2026-11-03",
        fim_hora: "15:00:00",
        dia_inteiro: false,
        status: "confirmed",
        link: "https://calendar.google.com/calendar/event?eid=teste",
        reuniao: null,
      },
    ],
  };
});
const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function abrir() {
  return render(
    <QueryClientProvider client={cliente}>
      <GoogleAgendaPanel />
    </QueryClientProvider>,
  );
}
describe("Eventos reais do Google na agenda", () => {
  it("mostra agenda manual e impede editar evento do processo compartilhado", () => {
    mock.google = false;
    mock.resultado = { ok: true, consultadoEm: "2026-11-07T10:00:00Z", eventos: [] };
    mock.locais = [
      {
        id: "compartilhado",
        proprietario_id: "outro",
        titulo: "Audiência compartilhada",
        descricao: "Local do encontro",
        local: "Fórum",
        inicio_data: "2026-11-03",
        fim_data: "2026-11-03",
        inicio_hora: "14:00:00",
        fim_hora: "15:00:00",
        dia_inteiro: false,
        status: "agendado",
        link: null,
      } as Compromisso,
    ];
    abrir();
    fireEvent.click(screen.getByRole("button", { name: /14:00.*Audiência compartilhada/ }));
    expect(screen.getByRole("button", { name: "Editar compromisso" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Enviar ao Google" })).toBeNull();
    expect(screen.getByRole("dialog")).toHaveTextContent("Compartilhado para consulta");
  });
  it("apresenta evento no calendário e permite consultar detalhes e abrir edição", () => {
    abrir();
    expect(screen.getByRole("table")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /14:00.*Audiência de teste/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Levar documentos");
    expect(screen.getByRole("link", { name: "Abrir no Google Agenda" })).toHaveAttribute(
      "href",
      "https://calendar.google.com/calendar/event?eid=teste",
    );
    fireEvent.click(screen.getByRole("button", { name: "Editar compromisso" }));
    expect(screen.getByText("Formulário de edição")).toBeInTheDocument();
  });
  it("mostra falha de configuração sem anunciar agenda livre", () => {
    mock.resultado = {
      ok: false,
      codigo: "CONFIGURACAO_PENDENTE",
      mensagem: "Faltam as credenciais de servidor",
    };
    abrir();
    expect(screen.getByRole("alert")).toHaveTextContent("Faltam as credenciais");
    expect(screen.queryByText("Nenhum evento nesta seleção")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(mock.refetch).toHaveBeenCalled();
  });
  it("só apresenta lista vazia depois de uma consulta concluída e oculta resultado antigo durante atualização", () => {
    mock.resultado = { ok: true, consultadoEm: "2026-11-03T15:00:00Z", eventos: [] };
    const view = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Lista" }));
    expect(screen.getByText("Nenhum evento nesta seleção")).toBeInTheDocument();
    mock.pendente = true;
    view.rerender(
      <QueryClientProvider client={cliente}>
        <GoogleAgendaPanel />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Carregando sua agenda");
    expect(screen.queryByText("Nenhum evento nesta seleção")).not.toBeInTheDocument();
  });
});
