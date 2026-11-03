import { cleanup, render, screen, fireEvent, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import type { Prazo } from "@/lib/prazos";
import type { Processo } from "@/lib/processos";
import { PrazosHoje } from "./PrazosHoje";
import { Stat } from "@/components/hub/kit";
import { AlarmClock } from "lucide-react";
import { useState } from "react";
const mock = vi.hoisted(() => ({
  dados: [] as Prazo[],
  processos: [] as Processo[],
  erro: false,
  erroProcessos: false,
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
}));
vi.mock("@/hooks/use-processos", () => ({
  useProcessos: () => ({
    data: mock.processos,
    isPending: false,
    isError: mock.erroProcessos,
    refetch: vi.fn(),
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
  }: {
    children: React.ReactNode;
    to: string;
    search?: Record<string, string>;
  }) => <a href={to + (search ? "?" + new URLSearchParams(search) : "")}>{children}</a>,
}));
afterEach(cleanup);
beforeEach(() => {
  mock.erro = false;
  mock.erroProcessos = false;
  const base = {
    id: "prazo",
    titulo: "Protocolar recurso",
    tipo: "prazo",
    status: "em_andamento",
    data_vencimento: "2026-11-03",
    hora_vencimento: "10:00:00",
    prioridade: "urgente",
    processo_id: "processo",
    profiles: { nome_completo: "Isabela Bronzeado", email: "teste@example.test" },
    descricao: "Conferir documentos antes do protocolo",
    processos: {
      id: "processo",
      numero: "0001234-56.2026.8.15.0001",
      titulo: "Defesa",
      arquivado: false,
      status: "em_andamento",
    },
  } as Prazo;
  mock.dados = [
    base,
    {
      ...base,
      id: "tarefa",
      titulo: "Organizar documentos",
      descricao: null,
      tipo: "tarefa",
      processo_id: null,
      processos: null,
      hora_vencimento: null,
    },
    { ...base, id: "feito", titulo: "Prazo concluído", status: "concluido" },
    { ...base, id: "amanha", titulo: "Prazo de amanhã", data_vencimento: "2026-11-04" },
    { ...base, id: "cancelado", titulo: "Prazo cancelado", status: "cancelado" },
  ];
  mock.processos = [
    {
      id: "processo",
      numero: "0001234-56.2026.8.15.0001",
      titulo: "Defesa",
      arquivado: false,
      status: "em_andamento",
      area: "Criminal",
      processo_clientes: [
        { cliente_id: "cliente", clientes: { nome: "Cliente A" } },
        { cliente_id: "cliente2", clientes: { nome: "Cliente B" } },
      ],
    } as Processo,
  ];
});
describe("Detalhes das pendências de hoje", () => {
  it("mostra clientes, número, horário e orientações apenas de pendências de hoje", () => {
    render(<PrazosHoje onClose={() => {}} />);
    expect(screen.getByText("Protocolar recurso")).toBeInTheDocument();
    expect(screen.getByText("0001234-56.2026.8.15.0001")).toBeInTheDocument();
    expect(screen.getByText("Cliente A, Cliente B")).toBeInTheDocument();
    expect(screen.getByText(/10:00.*Horário vencido/)).toBeInTheDocument();
    expect(screen.getByText("Conferir documentos antes do protocolo")).toBeInTheDocument();
    expect(screen.getByText("Tarefa sem processo vinculado")).toBeInTheDocument();
    expect(screen.queryByText("Prazo concluído")).not.toBeInTheDocument();
    expect(screen.queryByText("Prazo cancelado")).not.toBeInTheDocument();
    expect(screen.queryByText("Prazo de amanhã")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Abrir / editar prazo" })[0]).toHaveAttribute(
      "href",
      "/prazos?prazo=prazo",
    );
  });
  it("não transforma falha de consulta em ausência de prazos ou clientes", () => {
    mock.erroProcessos = true;
    const view = render(<PrazosHoje onClose={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("não foi possível consultar os clientes");
    expect(screen.getByText("Consulta indisponível")).toBeInTheDocument();
    view.unmount();
    mock.erro = true;
    render(<PrazosHoje onClose={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("0007_prazos_tarefas.sql");
    expect(screen.queryByText(/Nenhum prazo ou tarefa/)).not.toBeInTheDocument();
  });
  it("abre e fecha os detalhes pelo cartão e conserva um valor financeiro extenso", () => {
    function Painel() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Stat
            label="Prazos e tarefas hoje"
            value="2"
            icon={AlarmClock}
            emphasis
            onClick={() => setOpen(true)}
          />
          <Stat label="Honorários a receber" value="R$ 123.456.789.012,34" icon={AlarmClock} />
          {open && <PrazosHoje onClose={() => setOpen(false)} />}
        </>
      );
    }
    render(<Painel />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Prazos e tarefas hoje" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Protocolar recurso")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("R$ 123.456.789.012,34")).toBeInTheDocument();
  });
});
