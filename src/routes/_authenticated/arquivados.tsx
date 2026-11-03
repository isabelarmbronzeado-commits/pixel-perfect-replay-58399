import { createFileRoute } from "@tanstack/react-router";
import { ProcessosWorkspace } from "@/components/hub/processos/ProcessosWorkspace";

export const Route = createFileRoute("/_authenticated/arquivados")({
  head: () => ({ meta: [{ title: "Arquivados · Bronzeado Advocacia | Hub" }] }),
  validateSearch: (search: Record<string, unknown>): { processo?: string } =>
    typeof search["processo"] === "string" ? { processo: search["processo"] } : {},
  component: Page,
});
function Page() {
  const { processo } = Route.useSearch();
  return <ProcessosWorkspace arquivados initialId={processo} />;
}
