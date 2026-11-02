import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { ModulePage } from "@/components/hub/ModulePage";

export const Route = createFileRoute("/_authenticated/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Pessoas físicas e jurídicas atendidas pelo escritório." },
      { property: "og:title", content: "Clientes · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Pessoas físicas e jurídicas atendidas pelo escritório." },
    ],
  }),
  component: () => (
    <ModulePage title="Clientes" subtitle="Pessoas físicas e jurídicas atendidas pelo escritório." icon={Users} newLabel="Novo cliente" emptyTitle="Nenhum cliente cadastrado" emptyText="Cadastre o primeiro cliente com CPF/CNPJ, contato e endereço." sections={["Pessoa física ou jurídica, CPF/CNPJ validado", "Processos, compromissos, documentos e financeiro do cliente", "Botão para abrir conversa no WhatsApp (sem envio automático)", "Observações internas"]} />
  ),
});
