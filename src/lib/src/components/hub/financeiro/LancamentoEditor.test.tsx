import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LancamentoEditor } from "./LancamentoEditor";
import type { Lancamento } from "@/lib/financeiro";
const mock = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mock.rpc } }));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ data: { profile: { id: "responsavel" } } }),
}));
vi.mock("@/hooks/use-prazos", () => ({
  useRelogioSP: () => ({ dia: "2026-11-04", hora: "10:00:00" }),
}));
vi.mock("@/hooks/use-processos", () => ({
  useProcessos: () => ({ data: [], isPending: false, isError: false }),
  useOpcoesProcesso: () => ({
    data: {
      clientes: [{ id: "cliente", nome: "Cliente teste" }],
      pessoas: [{ id: "responsavel", nome_completo: "Responsável", ativo: true }],
    },
    isError: false,
  }),
}));
afterEach(cleanup);
beforeEach(() => mock.rpc.mockReset().mockResolvedValue({ error: null }));
const original = () =>
  ({
    id: "lancamento",
    descricao: "Honorários de teste",
    data_lancamento: "2026-11-01",
    valor_centavos: 100000,
    numero_parcelas: 1,
    responsavel_id: "responsavel",
    cliente_id: "cliente",
    processo_id: null,
    observacoes: "",
    updated_at: "2026-11-03T10:00:00Z",
    fin_parcelas: [
      {
        id: "parcela",
        numero: 1,
        valor_centavos: 100000,
        vencimento: "2026-11-03",
        updated_at: "2026-11-03T10:00:00Z",
        cancelado_em: null,
        fin_movimentos: [],
      },
    ],
  }) as unknown as Lancamento;
function conteudo(l: Lancamento) {
  return (
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <LancamentoEditor lancamento={l} onClose={vi.fn()} />
    </QueryClientProvider>
  );
}
describe("Edição de valores e datas financeiras", () => {
  it("continua criando novos lançamentos pelo fluxo original", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <LancamentoEditor onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Descrição *"), { target: { value: "Novo honorário" } });
    fireEvent.change(screen.getByLabelText("Cliente *"), { target: { value: "cliente" } });
    fireEvent.change(screen.getByLabelText("Valor total (R$) *"), { target: { value: "1500,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar lançamento" }));
    await waitFor(() =>
      expect(mock.rpc).toHaveBeenCalledWith(
        "fin_criar_lancamento",
        expect.objectContaining({
          p_dados: expect.objectContaining({ valor_centavos: 150000 }),
          p_parcelas: [{ valor_centavos: 150000, vencimento: "2026-11-04" }],
        }),
      ),
    );
  });
  it("edita o lançamento existente, preservando IDs e atualizando valor/vencimento", async () => {
    render(conteudo(original()));
    expect(screen.getByLabelText("Valor da parcela 1 (R$) *")).toHaveValue("1000,00");
    expect(screen.getByLabelText("Vencimento da parcela 1 *")).toHaveValue("2026-11-03");
    fireEvent.change(screen.getByLabelText("Valor da parcela 1 (R$) *"), {
      target: { value: "1200,00" },
    });
    fireEvent.change(screen.getByLabelText("Vencimento da parcela 1 *"), {
      target: { value: "2026-11-10" },
    });
    fireEvent.change(screen.getByLabelText("Data do lançamento *"), {
      target: { value: "2026-11-04" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar lançamento" }));
    await waitFor(() =>
      expect(mock.rpc).toHaveBeenCalledWith(
        "fin_atualizar_lancamento",
        expect.objectContaining({
          p_id: "lancamento",
          p_versao: "2026-11-03T10:00:00Z",
          p_dados: expect.objectContaining({ data_lancamento: "2026-11-04" }),
          p_parcelas: [
            expect.objectContaining({
              id: "parcela",
              valor_centavos: 120000,
              vencimento: "2026-11-10",
              recebido_centavos: 0,
            }),
          ],
        }),
      ),
    );
    expect(mock.rpc).toHaveBeenCalledTimes(1);
  });
  it("bloqueia valor inferior ao recebido sem enviar alteração", () => {
    const l = original();
    l.fin_parcelas[0]!.fin_movimentos = [{ valor_centavos: 40000, estornado_em: null } as never];
    render(conteudo(l));
    fireEvent.change(screen.getByLabelText("Valor da parcela 1 (R$) *"), {
      target: { value: "300,00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar lançamento" }));
    expect(screen.getByRole("alert")).toHaveTextContent("não pode ser menor");
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it("mantém o snapshot original mesmo se os dados atualizarem enquanto se edita", async () => {
    const l = original();
    const view = render(conteudo(l));
    fireEvent.change(screen.getByLabelText("Valor da parcela 1 (R$) *"), {
      target: { value: "1100,00" },
    });
    view.rerender(conteudo({ ...l, updated_at: "2026-11-04T11:00:00Z" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar lançamento" }));
    await waitFor(() =>
      expect(mock.rpc).toHaveBeenCalledWith(
        "fin_atualizar_lancamento",
        expect.objectContaining({ p_versao: l.updated_at }),
      ),
    );
  });
  it("mantém parcelas canceladas sem edição de valor ou data", () => {
    const l = original();
    l.fin_parcelas[0]!.cancelado_em = "2026-11-04T10:00:00Z";
    render(conteudo(l));
    expect(screen.getByLabelText("Valor da parcela 1 (R$) *")).toBeDisabled();
    expect(screen.getByLabelText("Vencimento da parcela 1 *")).toBeDisabled();
  });
  it("avisa sobre conflito de atualização e mantém o formulário aberto", async () => {
    mock.rpc.mockResolvedValueOnce({ error: { code: "40001" } });
    render(conteudo(original()));
    fireEvent.click(screen.getByRole("button", { name: "Salvar lançamento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Feche este formulário");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
