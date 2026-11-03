import { createFileRoute } from "@tanstack/react-router";
import { AgendaWorkspace } from "@/components/hub/agenda/AgendaWorkspace";
export const Route = createFileRoute("/_authenticated/agenda")({
  validateSearch: (search: Record<string, unknown>): { compromisso?: string } =>
    typeof search["compromisso"] === "string" ? { compromisso: search["compromisso"] } : {},
  head: () => ({ meta: [{ title: "Agenda · Bronzeado Advocacia | Hub" }] }),
  component: AgendaPage,
});
function AgendaPage() {
  const { compromisso } = Route.useSearch();
  return <AgendaWorkspace compromissoInicial={compromisso} />;
}
