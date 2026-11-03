import { createFileRoute } from "@tanstack/react-router";
import { FinanceiroWorkspace } from "@/components/hub/financeiro/FinanceiroWorkspace";
export const Route = createFileRoute("/_authenticated/financeiro")({
  head: () => ({ meta: [{ title: "Financeiro · Bronzeado Advocacia | Hub" }] }),
  component: FinanceiroWorkspace,
});
