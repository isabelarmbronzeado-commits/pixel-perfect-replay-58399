import { describe, it, expect } from "vitest";
import { podeEditarRegistro } from "./acesso-privado";
describe("Controles de edição por proprietário", () => {
  it("libera somente o proprietário identificado", () => {
    expect(podeEditarRegistro({ proprietario_id: "a" }, "a")).toBe(true);
    expect(podeEditarRegistro({ proprietario_id: "b" }, "a")).toBe(false);
    expect(podeEditarRegistro({ created_by: "a" }, "a")).toBe(false);
    expect(podeEditarRegistro({ proprietario_id: "a" }, undefined)).toBe(false);
  });
});
