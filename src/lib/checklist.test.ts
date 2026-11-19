import { describe, expect, it } from "vitest";
import { ordenarChecklist, tituloValido, type ItemChecklist } from "./checklist";

const item = (p: Partial<ItemChecklist>): ItemChecklist => ({
  id: p.id ?? "x",
  titulo: "t",
  urgente: false,
  anotacao: null,
  concluido: false,
  concluido_em: null,
  created_at: "2026-11-19T10:00:00Z",
  ...p,
});

describe("Checklist pessoal", () => {
  it("mostra urgentes pendentes no topo e concluídas por último", () => {
    const lista = ordenarChecklist([
      item({ id: "feita", concluido: true, concluido_em: "2026-11-19T12:00:00Z", urgente: true }),
      item({ id: "normal", created_at: "2026-11-19T09:00:00Z" }),
      item({ id: "urgente", urgente: true, created_at: "2026-11-19T11:00:00Z" }),
    ]);
    expect(lista.map((i) => i.id)).toEqual(["urgente", "normal", "feita"]);
  });
  it("não aceita nome vazio nem acima de 200 caracteres", () => {
    expect(tituloValido("   ")).toBeNull();
    expect(tituloValido("a".repeat(201))).toBeNull();
    expect(tituloValido("  Ligar   para cliente ")).toBe("Ligar para cliente");
  });
});
