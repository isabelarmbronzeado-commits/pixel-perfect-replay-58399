import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { OrcamentosWorkspace } from "./OrcamentosWorkspace";
import { SERVICOS_OAB } from "@/lib/orcamentos";
afterEach(cleanup);
function escolher(id: string) {
  const servico = SERVICOS_OAB.find((s) => s.id === id)!;
  fireEvent.click(screen.getByRole("button", { name: "Selecionar serviço da OAB/PB" }));
  fireEvent.change(screen.getByLabelText("Buscar serviço na lista"), {
    target: { value: servico.servico },
  });
  fireEvent.click(screen.getByText(servico.servico));
}

describe("Calculadora no hub", () => {
  it("mostra os serviços completos na página com busca, sem opções vazias, e preserva a seleção ao cancelar", () => {
    render(<OrcamentosWorkspace />);
    const s = SERVICOS_OAB.find((s) => s.servico.length > 200)!;
    escolher(s.id);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Selecionar serviço da OAB/PB" })).toHaveTextContent(
      s.servico,
    );
    fireEvent.click(screen.getByRole("button", { name: "Selecionar serviço da OAB/PB" }));
    fireEvent.change(screen.getByLabelText("Buscar serviço na lista"), {
      target: { value: "nenhum-assunto-xyz" },
    });
    expect(screen.getByText(/Nenhum serviço encontrado/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voltar sem alterar" }));
    expect(screen.getByRole("button", { name: "Selecionar serviço da OAB/PB" })).toHaveTextContent(
      s.servico,
    );
  });
  it("solicita a base somente quando usada e explica quando o percentual perde para as horas", () => {
    render(<OrcamentosWorkspace />);
    escolher(SERVICOS_OAB.find((s) => s.servico === "Com orientação verbal")!.id);
    expect(
      screen.queryByLabelText("Base econômica para os percentuais (R$)"),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Percentual contratual pretendido (%)"), {
      target: { value: "1" },
    });
    fireEvent.change(screen.getByLabelText("Base econômica para os percentuais (R$)"), {
      target: { value: "1000,00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Calcular orçamento" }));
    expect(screen.getByText(/por isso, alterar a base pode não mudar o total/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Base econômica para os percentuais (R$)"), {
      target: { value: "100000,00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Calcular orçamento" }));
    expect(
      screen.getByText(/Critério que definiu o resultado: percentual pretendido/),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Percentual contratual pretendido (%)"), {
      target: { value: "0" },
    });
    expect(
      screen.queryByLabelText("Base econômica para os percentuais (R$)"),
    ).not.toBeInTheDocument();
  });
  it("calcula o orçamento e retira o resultado anterior após alterar o preenchimento", () => {
    render(<OrcamentosWorkspace />);
    escolher(SERVICOS_OAB.find((s) => s.servico === "Com orientação verbal")!.id);
    fireEvent.click(screen.getByRole("button", { name: "Calcular orçamento" }));
    expect(screen.getByText("Memória do cálculo")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Horas estimadas de trabalho"), {
      target: { value: "3" },
    });
    expect(screen.queryByText("Memória do cálculo")).not.toBeInTheDocument();
  });
  it("separa sucumbência dos valores contratuais e calcula 10% de 50 mil", () => {
    render(<OrcamentosWorkspace />);
    fireEvent.keyDown(screen.getByRole("tab", { name: "Honorários contratuais" }), {
      key: "ArrowRight",
    });
    expect(screen.getByRole("tab", { name: "Honorários sucumbenciais" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.change(screen.getByLabelText("Valor da causa (R$)"), {
      target: { value: "50.000,00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Calcular sucumbência" }));
    expect(screen.getByText(/5\.000,00/)).toBeInTheDocument();
    expect(screen.getByText(/não é descontado automaticamente/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Percentual de sucumbência (%)"), {
      target: { value: "12" },
    });
    expect(screen.queryByText(/5\.000,00/)).not.toBeInTheDocument();
  });
  it("filtra o catálogo por área e exibe erro sem resultado falso", () => {
    render(<OrcamentosWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Selecionar área da tabela" }));
    fireEvent.click(screen.getByText(SERVICOS_OAB.find((s) => s.area.startsWith("XII —"))!.area));
    const s = SERVICOS_OAB.find((s) => s.area.startsWith("XII —"))!;
    escolher(s.id);
    fireEvent.change(screen.getByLabelText("Horas estimadas de trabalho"), {
      target: { value: "-2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Calcular orçamento" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Memória do cálculo")).not.toBeInTheDocument();
  });
});
