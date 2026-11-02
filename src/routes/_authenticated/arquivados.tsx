import { createFileRoute } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import { ModulePage } from "@/components/hub/ModulePage";

export const Route = createFileRoute("/_authenticated/arquivados")({
  head: () => ({
    meta: [
      { title: "Arquivados · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Processos concluídos ou encerrados." },
      { property: "og:title", content: "Arquivados · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Processos concluídos ou encerrados." },
    ],
  }),
  component: () => (
    <ModulePage title="Arquivados" subtitle="Processos concluídos ou encerrados." icon={Archive} emptyTitle="Nenhum processo arquivado" emptyText="Processos marcados como Concluído ou Encerrado aparecerão aqui e podem ser reabertos." sections={["Reabertura sem perda de vínculos", "Pendências continuam visíveis em prazos e financeiro"]} />
  ),
});
