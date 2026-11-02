import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { ModulePage } from "@/components/hub/ModulePage";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Usuários, permissões e integrações." },
      { property: "og:title", content: "Configurações · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Usuários, permissões e integrações." },
    ],
  }),
  component: () => (
    <ModulePage title="Configurações" subtitle="Usuários, permissões e integrações." icon={Settings} emptyTitle="Nenhum usuário convidado" emptyText="Os convites para os advogados serão habilitados na etapa de login." sections={["Perfis Administrador e Advogado", "Acesso somente por convite", "Restrição ao financeiro e a processos confidenciais", "Autorização do Google Agenda separada do login", "Modo de demonstração identificado"]} />
  ),
});
