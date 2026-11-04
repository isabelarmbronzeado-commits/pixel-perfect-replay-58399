import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FinanceiroWorkspace } from "./FinanceiroWorkspace";
import type { Lancamento } from "@/lib/financeiro";
const mock = vi.hoisted(() => ({ admin: true, erro: false, dados: [] as Lancamento[] }));
vi.mock("@/hooks/use-financeiro", () => ({
  useFinanceiro: () => ({
    data: mock.dados,
    isPending: false,
    isError: mock.erro,
    error: { code: "PGRST205" },
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ data: { isAdmin: mock.admin }, isPending: false, isError: false }),
}));
vi.mock("@/hooks/use-prazos", () => ({
  useRelogioSP: () => ({ dia: "2026-11-03", hora: "12:00:00" }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("./FinanceiroGraficos", () => ({
  default: ({ lancamentos }: { lancamentos: Lancamento[] }) => (
    <div data-testid="graficos-areas">
      {lancamentos.map((l) => l.processos?.area || "Sem área vinculada").join("|")}
    </div>
  ),
}));
vi.mock("./LancamentoEditor", () => ({ LancamentoEditor: () => <p>Editor financeiro aberto</p> }));
vi.mock("./FinanceiroAcoes", () => ({ FinanceiroAcoes: () => <p>Pagamento aberto</p> }));
afterEach(cleanup);
beforeEach(() => {
  mock.admin = true;
  mock.erro = false;
  mock.dados = ["Criminal", "Família"].map((area, i) => ({
    id: `g${i}`,
    descricao: `Honorários de ${area}`,
    origem: "honorarios",
    natureza: "receber",
    tipo_honorario: "contratual",
    cliente_id: `c${i}`,
    processo_id: `p${i}`,
    responsavel_id: null,
    valor_centavos: 100000,
    data_lancamento: "2026-11-01",
    observacoes: null,
    numero_parcelas: 1,
    requisicao: {},
    created_by: null,
    created_at: "",
    updated_by: null,
    updated_at: "",
    clientes: { nome: `Cliente ${i}` },
    processos: {
      id: `p${i}`,
      titulo: `Processo ${i}`,
      numero: null,
      area,
      arquivado: false,
      status: "em_andamento",
    },
    profiles: null,
    fin_parcelas: [
      {
        id: `pa${i}`,
        lancamento_id: `g${i}`,
        numero: 1,
        valor_centavos: 100000,
        vencimento: "2026-11-05",
        cancelado_em: null,
        cancelado_por: null,
        motivo_cancelamento: null,
        updated_by: null,
        updated_at: "",
        fin_movimentos: [],
      },
    ],
  }));
});
describe("Filtro financeiro por área", () => {
  it("abre a edição diretamente na parcela sem cancelá-la", () => {
    render(<FinanceiroWorkspace />);
    fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0]!);
    expect(screen.getByText("Editor financeiro aberto")).toBeInTheDocument();
  });
  it("aplica a mesma seleção aos registros e aos dados dos gráficos", async () => {
    render(<FinanceiroWorkspace />);
    expect(await screen.findByTestId("graficos-areas")).toHaveTextContent("Criminal|Família");
    fireEvent.change(screen.getByLabelText("Filtrar financeiro por área"), {
      target: { value: "Família" },
    });
    expect(screen.getByTestId("graficos-areas")).toHaveTextContent(/^Família$/);
    expect(screen.getByText("Honorários de Família")).toBeInTheDocument();
    expect(screen.queryByText("Honorários de Criminal")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Novo lançamento"));
    expect(screen.getByText("Editor financeiro aberto")).toBeInTheDocument();
  });
  it("não exibe valores a quem não for administradora", () => {
    mock.admin = false;
    render(<FinanceiroWorkspace />);
    expect(screen.getByText("O financeiro está restrito à Administradora.")).toBeInTheDocument();
    expect(screen.queryByText("Honorários de Criminal")).not.toBeInTheDocument();
  });
  it("não mostra saldo zero quando a atualização do banco está ausente", () => {
    mock.erro = true;
    render(<FinanceiroWorkspace />);
    expect(screen.getByRole("alert")).toHaveTextContent("0008_financeiro.sql");
    expect(screen.queryByText("Honorários a receber")).not.toBeInTheDocument();
  });
});
