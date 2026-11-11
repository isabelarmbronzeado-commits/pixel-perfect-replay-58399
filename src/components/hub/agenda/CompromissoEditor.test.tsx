import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Compromisso } from "@/lib/agenda";
import { CompromissoEditor } from "./CompromissoEditor";

const mock = vi.hoisted(() => ({
  salvar: vi.fn(),
  dono: "10000000-0000-4000-8000-000000000001",
  colega: "10000000-0000-4000-8000-000000000002",
}));
vi.mock("@/lib/agenda-unificada.functions", () => ({ salvarAgendaUnificada: mock.salvar }));
vi.mock("@/hooks/use-acesso", () => ({
  useAcesso: () => ({ data: { id: mock.dono, google: false } }),
}));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ data: { profile: { id: mock.dono } } }),
}));
vi.mock("@/hooks/use-processos", () => ({
  useProcessos: () => ({ data: [] }),
  useOpcoesProcesso: () => ({
    data: {
      clientes: [],
      pessoas: [
        { id: mock.dono, nome_completo: "Proprietária", ativo: true },
        { id: mock.colega, nome_completo: "Colega", ativo: true },
        { id: "inativo", nome_completo: "Perfil inativo", ativo: false },
      ],
    },
  }),
}));

function abrir(compromisso: Compromisso | null = null) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CompromissoEditor compromisso={compromisso} onClose={() => {}} dia="2026-11-11" />
    </QueryClientProvider>,
  );
}
afterEach(cleanup);
beforeEach(() => mock.salvar.mockReset().mockResolvedValue({ ok: true, mensagem: "Salvo" }));

describe("Participantes de compromisso", () => {
  it("salva um compromisso sem processo para o colega selecionado", async () => {
    abrir();
    const grupo = screen.getByRole("group", { name: "Compartilhar com" });
    expect(grupo).not.toHaveTextContent("Proprietária");
    expect(grupo).not.toHaveTextContent("Perfil inativo");
    fireEvent.change(screen.getByLabelText("Título *"), { target: { value: "Reunião" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Colega" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar compromisso" }));
    await waitFor(() =>
      expect(mock.salvar).toHaveBeenCalledWith({
        data: expect.objectContaining({
          participantes: [mock.colega],
          dados: expect.objectContaining({ processo_id: "" }),
        }),
      }),
    );
  });

  it("preenche o compartilhamento atual e envia uma lista vazia quando o dono retira o acesso", async () => {
    abrir({
      id: mock.dono,
      titulo: "Reunião",
      tipo: "reuniao",
      inicio_data: "2026-11-11",
      fim_data: "2026-11-11",
      dia_inteiro: true,
      status: "agendado",
      lembrete_minutos: 0,
      participantes: [mock.colega],
    } as Compromisso);
    const colega = screen.getByRole("checkbox", { name: "Colega" });
    expect(colega).toBeChecked();
    fireEvent.click(colega);
    fireEvent.click(screen.getByRole("button", { name: "Salvar compromisso" }));
    await waitFor(() =>
      expect(mock.salvar).toHaveBeenCalledWith({
        data: expect.objectContaining({ participantes: [] }),
      }),
    );
  });
});
