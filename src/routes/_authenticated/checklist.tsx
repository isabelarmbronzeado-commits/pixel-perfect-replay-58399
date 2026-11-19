import { createFileRoute } from "@tanstack/react-router";
import { ChecklistWorkspace } from "@/components/hub/checklist/ChecklistWorkspace";

export const Route = createFileRoute("/_authenticated/checklist")({
  head: () => ({
    meta: [
      { title: "Meu checklist · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Checklist pessoal de tarefas do dia a dia." },
      { property: "og:title", content: "Meu checklist · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Checklist pessoal de tarefas do dia a dia." },
    ],
  }),
  component: ChecklistWorkspace,
});
