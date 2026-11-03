import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SeletorServico, SeletorArea } from "./SeletorServico";
import { SERVICOS_OAB } from "@/lib/orcamentos";
afterEach(cleanup);
describe("Listas da calculadora", () => {
  it.each(["Todas", "IV", "V", "VII", "XI", "XII"])(
    "apresenta nomes e permite escolher em %s sem precisar abrir uma lista nativa",
    (area) => {
      const dados = SERVICOS_OAB.filter((s) => area === "Todas" || s.area.startsWith(`${area} —`));
      expect(dados.length).toBeGreaterThan(0);
      const mudar = vi.fn();
      render(<SeletorServico servicos={dados} valor="" onChange={mudar} />);
      fireEvent.click(screen.getByRole("button", { name: "Selecionar serviço da OAB/PB" }));
      const regiao = screen.getByRole("region", { name: "Lista de serviço da oab/pb" });
      const lista = within(regiao).getByRole("list");
      expect(within(lista).getAllByRole("listitem")).toHaveLength(Math.min(20, dados.length));
      expect(
        within(within(lista).getAllByRole("listitem")[0]!).getByText(dados[0]!.servico),
      ).toBeVisible();
      fireEvent.click(within(lista).getAllByRole("button")[0]!);
      expect(mudar).toHaveBeenCalledWith(dados[0]!.id);
      expect(screen.queryByRole("region")).not.toBeInTheDocument();
    },
  );
  it("pagina todos os 520 resultados sem perder serviços", () => {
    render(<SeletorServico servicos={SERVICOS_OAB} valor="" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Selecionar serviço da OAB/PB" }));
    expect(screen.getByRole("status")).toHaveTextContent("1–20 de 520");
    for (let pagina = 0; pagina < 26; pagina++) {
      const itens = screen.getAllByRole("listitem");
      expect(itens).toHaveLength(20);
      itens.forEach((item, i) =>
        expect(item).toHaveTextContent(SERVICOS_OAB[pagina * 20 + i]!.servico),
      );
      if (pagina < 25) fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    }
    expect(screen.getByRole("status")).toHaveTextContent("501–520 de 520");
    expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
  }, 15000);
  it("a busca encontra o último serviço e volta à primeira página, e Escape fecha sem selecionar", () => {
    const mudar = vi.fn();
    render(<SeletorServico servicos={SERVICOS_OAB} valor="" onChange={mudar} />);
    fireEvent.click(screen.getByRole("button", { name: "Selecionar serviço da OAB/PB" }));
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    fireEvent.change(screen.getByLabelText("Buscar serviço na lista"), {
      target: { value: SERVICOS_OAB.at(-1)!.servico },
    });
    expect(screen.getByRole("status")).toHaveTextContent(/Exibindo 1–/);
    expect(screen.getByRole("list")).toHaveTextContent(SERVICOS_OAB.at(-1)!.servico);
    fireEvent.keyDown(screen.getByLabelText("Buscar serviço na lista"), { key: "Escape" });
    expect(mudar).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Selecionar serviço da OAB/PB" })).toHaveFocus();
  });
  it("mostra o nome completo das áreas e permite voltar a todas", () => {
    const areas = [...new Set(SERVICOS_OAB.map((s) => s.area))];
    const mudar = vi.fn();
    render(<SeletorArea areas={areas} valor={areas[3]!} onChange={mudar} />);
    expect(screen.getByRole("button", { name: "Selecionar área da tabela" })).toHaveTextContent(
      areas[3]!,
    );
    fireEvent.click(screen.getByRole("button", { name: "Selecionar área da tabela" }));
    fireEvent.click(screen.getByText("Todas as áreas"));
    expect(mudar).toHaveBeenCalledWith("");
  });
});
