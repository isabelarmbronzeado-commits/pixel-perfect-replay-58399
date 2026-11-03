import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { OrcamentosWorkspace } from "./OrcamentosWorkspace";
import { SERVICOS_OAB } from "@/lib/orcamentos";
afterEach(cleanup);
describe("Calculadora no hub", () => {
  it("calcula o orçamento e retira o resultado anterior após alterar o preenchimento", () => {
    render(<OrcamentosWorkspace />);
    fireEvent.change(screen.getByLabelText("Serviço da OAB/PB"), {
      target: { value: SERVICOS_OAB.find((s) => s.servico === "Com orientação verbal")!.id },
    });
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
    fireEvent.change(screen.getByLabelText("Área da tabela"), {
      target: { value: SERVICOS_OAB.find((s) => s.area.startsWith("XII —"))!.area },
    });
    const s = SERVICOS_OAB.find((s) => s.area.startsWith("XII —"))!;
    fireEvent.change(screen.getByLabelText("Serviço da OAB/PB"), { target: { value: s.id } });
    fireEvent.change(screen.getByLabelText("Horas estimadas de trabalho"), {
      target: { value: "-2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Calcular orçamento" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Memória do cálculo")).not.toBeInTheDocument();
  });
});
