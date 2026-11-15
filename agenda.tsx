import { createFileRoute } from "@tanstack/react-router";
import { GoogleAgendaPanel } from "@/components/hub/agenda/GoogleAgendaPanel";
import { NotificacoesAgenda } from "@/components/hub/agenda/NotificacoesAgenda";
export const Route = createFileRoute("/_authenticated/agenda")({
  head: () => ({
    meta: [{ title: "Agenda · Bronzeado Advocacia | Hub" }],
    links: [
      { rel: "manifest", href: "/hub-agenda.webmanifest" },
      { rel: "apple-touch-icon", href: "/hub-notificacao-192.png" },
    ],
  }),
  validateSearch: (
    s: Record<string, unknown>,
  ): { compromisso?: string; evento?: string; dia?: string } => ({
    ...(typeof s["compromisso"] === "string" ? { compromisso: s["compromisso"] } : {}),
    ...(typeof s["evento"] === "string" ? { evento: s["evento"] } : {}),
    ...(typeof s["dia"] === "string" ? { dia: s["dia"] } : {}),
  }),
  component: Page,
});
function Page() {
  const { compromisso, evento, dia } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <>
      <NotificacoesAgenda />
      <GoogleAgendaPanel
        compromissoInicial={compromisso}
        eventoInicial={evento}
        diaInicial={dia}
        onCloseInitial={() => void navigate({ search: {}, replace: true })}
      />
    </>
  );
}
