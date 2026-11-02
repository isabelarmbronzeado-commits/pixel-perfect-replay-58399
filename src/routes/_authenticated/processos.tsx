import { createFileRoute } from "@tanstack/react-router";
import { Scale } from "lucide-react";
import { ModulePage } from "@/components/hub/ModulePage";

export const Route = createFileRoute("/_authenticated/processos")({
  head: () => ({
    meta: [
      { title: "Processos · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Cadastro e acompanhamento dos processos ativos." },
      { property: "og:title", content: "Processos · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Cadastro e acompanhamento dos processos ativos." },
    ],
  }),
  component: () => (
    <ModulePage title="Processos" subtitle="Cadastro e acompanhamento dos processos ativos." icon={Scale} newLabel="Novo processo" emptyTitle="Nenhum processo cadastrado" emptyText="Cadastre o primeiro processo com número, clientes, parte contrária e responsável." sections={["Página individual com abas: resumo, histórico, prazos, compromissos, documentos, financeiro", "Múltiplos clientes por processo", "Status: Em análise, Em andamento, Suspenso, Concluído, Encerrado", "Arquivamento automático ao concluir/encerrar, com reabertura", "Documentos em armazenamento privado", "Histórico manual com data, descrição e autor"]} />
  ),
});
