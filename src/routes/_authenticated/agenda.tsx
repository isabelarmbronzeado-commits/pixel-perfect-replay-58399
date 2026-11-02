import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { ModulePage } from "@/components/hub/ModulePage";

export const Route = createFileRoute("/_authenticated/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Audiências, reuniões, atendimentos e diligências." },
      { property: "og:title", content: "Agenda · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Audiências, reuniões, atendimentos e diligências." },
    ],
  }),
  component: () => (
    <ModulePage title="Agenda" subtitle="Audiências, reuniões, atendimentos e diligências." icon={CalendarDays} newLabel="Novo compromisso" emptyTitle="Nenhum compromisso" emptyText="Crie um compromisso ou conecte o Google Agenda do escritório." sections={["Visualizações mensal, semanal e diária", "Conexão real com o Google Agenda (pendente — etapa 6)", "Escolha do calendário compartilhado", "Sincronização sem duplicações e regra explícita de conflitos", "Convites só com ação explícita", "Sem dados sensíveis nas descrições por padrão"]} />
  ),
});
