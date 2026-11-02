import { createFileRoute } from "@tanstack/react-router";
import { ListChecks } from "lucide-react";
import { ModulePage } from "@/components/hub/ModulePage";

export const Route = createFileRoute("/_authenticated/prazos")({
  head: () => ({
    meta: [
      { title: "Prazos e tarefas · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Prazos processuais e tarefas internas." },
      { property: "og:title", content: "Prazos e tarefas · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Prazos processuais e tarefas internas." },
    ],
  }),
  component: () => (
    <ModulePage title="Prazos e tarefas" subtitle="Prazos processuais e tarefas internas." icon={ListChecks} newLabel="Novo prazo" emptyTitle="Nenhum prazo ou tarefa" emptyText="Cadastre um prazo informando a data final conferida pelo advogado." sections={["Lista e quadro por status", "Filtros por responsável, processo e vencimento", "Destaque de vencidos, hoje e próximos 7 dias (ícone + texto, não só cor)", "Lembretes dentro do aplicativo", "Criar evento no Google Agenda a partir do prazo", "Sem cálculo jurídico automático"]} />
  ),
});
