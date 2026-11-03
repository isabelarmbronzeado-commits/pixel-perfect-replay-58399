import { createFileRoute } from "@tanstack/react-router";
import { OrcamentosWorkspace } from "@/components/hub/orcamentos/OrcamentosWorkspace";
export const Route = createFileRoute("/_authenticated/orcamentos")({
  head: () => ({ meta: [{ title: "Calculadora de orçamentos · Bronzeado Advocacia | Hub" }] }),
  component: OrcamentosWorkspace,
});
