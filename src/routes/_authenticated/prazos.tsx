import { createFileRoute } from "@tanstack/react-router";
import { PrazosWorkspace } from "@/components/hub/prazos/PrazosWorkspace";
export const Route = createFileRoute("/_authenticated/prazos")({
  head: () => ({ meta: [{ title: "Prazos e tarefas · Bronzeado Advocacia | Hub" }] }),
  validateSearch: (search: Record<string, unknown>): { prazo?: string } =>
    typeof search["prazo"] === "string" ? { prazo: search["prazo"] } : {},
  component: Page,
});

function Page() {
  const { prazo } = Route.useSearch();
  return <PrazosWorkspace prazoInicial={prazo} />;
}
