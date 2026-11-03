import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AgendaWorkspace } from "@/components/hub/agenda/AgendaWorkspace";
import { GoogleAgendaPanel } from "@/components/hub/agenda/GoogleAgendaPanel";
import { Button } from "@/components/hub/forms";
export const Route = createFileRoute("/_authenticated/agenda")({
  head: () => ({ meta: [{ title: "Agenda · Bronzeado Advocacia | Hub" }] }),
  validateSearch: (search: Record<string, unknown>): { compromisso?: string } =>
    typeof search["compromisso"] === "string" ? { compromisso: search["compromisso"] } : {},
  component: AgendaPage,
});
function AgendaPage() {
  const { compromisso } = Route.useSearch();
  const [fonte, setFonte] = useState(compromisso ? "interna" : "google");
  useEffect(() => {
    if (compromisso) setFonte("interna");
  }, [compromisso]);
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Origem dos compromissos">
        <Button
          variant={fonte === "google" ? "primary" : "outline"}
          aria-pressed={fonte === "google"}
          onClick={() => setFonte("google")}
        >
          Google Agenda · Jurídica
        </Button>
        <Button
          variant={fonte === "interna" ? "primary" : "outline"}
          aria-pressed={fonte === "interna"}
          onClick={() => setFonte("interna")}
        >
          Agenda interna
        </Button>
      </div>
      {fonte === "google" ? (
        <GoogleAgendaPanel />
      ) : (
        <AgendaWorkspace compromissoInicial={compromisso} />
      )}
    </div>
  );
}
