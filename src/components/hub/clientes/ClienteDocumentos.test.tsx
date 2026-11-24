import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClienteDocumentos } from "./ClienteDocumentos";
const m = vi.hoisted(() => ({
  from: vi.fn(),
  bucket: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
  insert: vi.fn(),
  range: vi.fn(),
  admin: true,
  error: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: m.from, storage: { from: m.bucket } },
}));
vi.mock("@/hooks/use-profile", () => ({
  useProfile: () => ({ data: { isAdmin: m.admin, profile: { id: "dono" } } }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: m.error } }));
const doc = {
  id: "doc",
  cliente_id: "cliente",
  nome: "Contrato.pdf",
  storage_path: "cliente/doc.pdf",
  tamanho: 12,
  created_at: "2026-11-07T10:00:00Z",
};
function setup() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <ClienteDocumentos clienteId="cliente" donoId="dono" />
    </QueryClientProvider>,
  );
}
function choose(file: File) {
  fireEvent.change(screen.getByLabelText("Arquivo"), { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar documento" }));
}
afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  m.admin = true;
  m.range.mockResolvedValue({ data: [], error: null });
  m.insert.mockResolvedValue({ error: null });
  m.upload.mockResolvedValue({ error: null });
  m.remove.mockResolvedValue({ error: null });
  m.bucket.mockReturnValue({ upload: m.upload, remove: m.remove, download: m.download });
  m.from.mockImplementation(() => {
    const q: Record<string, unknown> = {
      select: () => q,
      eq: () => q,
      order: () => q,
      range: m.range,
      insert: m.insert,
    };
    return q;
  });
  vi.stubGlobal("crypto", { randomUUID: () => "00000000-0000-4000-8000-000000000001" });
});
describe("Pasta privada de documentos do cliente", () => {
  it("envia para caminho aleatório, sem nome do arquivo, e vincula ao cliente", async () => {
    setup();
    await screen.findByText("Nenhum documento vinculado.");
    choose(new File(["pdf"], "Procuração.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(m.insert).toHaveBeenCalled());
    expect(m.bucket).toHaveBeenCalledWith("documentos-clientes");
    expect(m.upload).toHaveBeenCalledWith(
      "cliente/00000000-0000-4000-8000-000000000001.pdf",
      expect.any(File),
      { upsert: false },
    );
    expect(m.insert).toHaveBeenCalledWith(
      expect.objectContaining({ cliente_id: "cliente", nome: "Procuração.pdf", tamanho: 3 }),
    );
  });
  it("recusa HTML e arquivo vazio antes do envio", async () => {
    setup();
    await screen.findByText("Nenhum documento vinculado.");
    choose(new File(["script"], "pagina.html"));
    await waitFor(() => expect(m.error).toHaveBeenCalled());
    expect(m.upload).not.toHaveBeenCalled();
    choose(new File([], "vazio.pdf"));
    await waitFor(() => expect(m.error).toHaveBeenCalledTimes(2));
    expect(m.upload).not.toHaveBeenCalled();
  });
  it("desfaz o upload se o vínculo falhar", async () => {
    m.insert.mockResolvedValue({ error: { code: "42501" } });
    setup();
    await screen.findByText("Nenhum documento vinculado.");
    choose(new File(["pdf"], "Contrato.pdf"));
    await waitFor(() =>
      expect(m.remove).toHaveBeenCalledWith(["cliente/00000000-0000-4000-8000-000000000001.pdf"]),
    );
    await waitFor(() =>
      expect(m.error).toHaveBeenCalledWith(expect.stringContaining("envio foi desfeito")),
    );
  });
  it("não informa pasta vazia quando a consulta falha", async () => {
    m.range.mockResolvedValue({ data: null, error: { code: "42501" } });
    setup();
    await screen.findByRole("alert");
    expect(screen.queryByText("Nenhum documento vinculado.")).toBeNull();
  });
  it("permite ao proprietário da pasta baixar sem link público", async () => {
    m.admin = false;
    m.range.mockResolvedValue({ data: [doc], error: null });
    m.download.mockResolvedValue({ error: { code: "401" } });
    setup();
    await screen.findByText("Contrato.pdf");
    expect(screen.getByRole("button", { name: "Excluir Contrato.pdf" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Baixar Contrato.pdf" }));
    await waitFor(() => expect(m.download).toHaveBeenCalledWith("cliente/doc.pdf"));
  });
  it("preserva cadastro quando a remoção do arquivo falha", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    m.range.mockResolvedValue({ data: [doc], error: null });
    m.remove.mockResolvedValue({ error: { code: "42501" } });
    setup();
    await screen.findByText("Contrato.pdf");
    fireEvent.click(screen.getByRole("button", { name: "Excluir Contrato.pdf" }));
    await waitFor(() =>
      expect(m.error).toHaveBeenCalledWith(expect.stringContaining("registro foi preservado")),
    );
  });
});
