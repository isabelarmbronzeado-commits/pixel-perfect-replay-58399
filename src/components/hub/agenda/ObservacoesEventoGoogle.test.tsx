import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { ObservacoesEventoGoogle } from "./ObservacoesEventoGoogle";
import { linksObservacoes, type ObservacaoGoogle } from "@/lib/google-evento-observacoes";
const mock = vi.hoisted(() => ({
  ler: vi.fn(),
  salvar: vi.fn(),
  registros: new Map<string, string>(),
}));
vi.mock("@/lib/google-evento-observacoes", async () => ({
  ...(await vi.importActual("@/lib/google-evento-observacoes")),
  lerObservacaoGoogle: mock.ler,
  salvarObservacaoGoogle: mock.salvar,
}));
afterEach(cleanup);
beforeEach(() => {
  mock.registros.clear();
  mock.ler
    .mockReset()
    .mockImplementation(async (id: string) =>
      mock.registros.has(id)
        ? ({ evento_id: id, observacoes: mock.registros.get(id) } as ObservacaoGoogle)
        : null,
    );
  mock.salvar.mockReset().mockImplementation(async (id: string, texto: string) => {
    mock.registros.set(id, texto);
    return { evento_id: id, observacoes: texto } as ObservacaoGoogle;
  });
});
function abrir(id = "evento-1") {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <ObservacoesEventoGoogle eventoId={id} onAlterada={vi.fn()} onGravando={vi.fn()} />
    </QueryClientProvider>,
  );
}
describe("Observações salvas por evento", () => {
  it("salva, reabre e mantém anotação separada de outro evento", async () => {
    const view = abrir();
    const campo = screen.getByRole("textbox", { name: "Observações" });
    await waitFor(() => expect(campo).toBeEnabled());
    fireEvent.change(campo, {
      target: { value: "Levar documentos\nhttps://meet.google.com/abc-defg-hij" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar observações" }));
    await screen.findByText("Observações salvas.");
    expect(mock.salvar).toHaveBeenCalledWith(
      "evento-1",
      "Levar documentos\nhttps://meet.google.com/abc-defg-hij",
    );
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "https://meet.google.com/abc-defg-hij",
    );
    view.unmount();
    const outra = abrir("evento-2");
    await waitFor(() => expect(screen.getByRole("textbox")).toBeEnabled());
    expect(screen.getByRole("textbox")).toHaveValue("");
    outra.unmount();
    abrir();
    await waitFor(() =>
      expect(screen.getByRole("textbox")).toHaveValue(
        "Levar documentos\nhttps://meet.google.com/abc-defg-hij",
      ),
    );
  });
  it("bloqueia gravação se não conseguiu carregar a observação existente", async () => {
    mock.ler.mockRejectedValue({ code: "42P01" });
    abrir();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "0010_google_evento_observacoes.sql",
    );
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Salvar observações" })).toBeDisabled();
    expect(mock.salvar).not.toHaveBeenCalled();
  });
  it("preserva o texto quando o salvamento falha", async () => {
    mock.salvar.mockRejectedValue(new Error("offline"));
    abrir();
    await waitFor(() => expect(screen.getByRole("textbox")).toBeEnabled());
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Minha anotação" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar observações" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Seu texto continua");
    expect(screen.getByRole("textbox")).toHaveValue("Minha anotação");
  });
  it("só transforma endereços web em atalhos e remove repetições", () => {
    expect(
      linksObservacoes(
        "javascript:alert(1) https://meet.google.com/teste. https://meet.google.com/teste",
      ),
    ).toEqual(["https://meet.google.com/teste"]);
    expect(linksObservacoes("https://usuario:senha@example.com")).toEqual([]);
  });
});
