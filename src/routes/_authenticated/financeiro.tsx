import { createFileRoute } from "@tanstack/react-router";
import { Wallet } from "lucide-react";
import { ModulePage } from "@/components/hub/ModulePage";

export const Route = createFileRoute("/_authenticated/financeiro")({
  head: () => ({
    meta: [
      { title: "Financeiro · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Honorários, recebimentos, despesas e valores de terceiros." },
      { property: "og:title", content: "Financeiro · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Honorários, recebimentos, despesas e valores de terceiros." },
    ],
  }),
  component: () => (
    <ModulePage title="Financeiro" subtitle="Honorários, recebimentos, despesas e valores de terceiros." icon={Wallet} newLabel="Novo lançamento" emptyTitle="Nenhum lançamento" emptyText="Cadastre um contrato de honorários ou uma despesa para começar." sections={["Contratos de honorários com parcelas", "Recebimentos parciais com data efetiva", "Contas a pagar e despesas", "Valores de terceiros separados da receita", "Gráficos mensais e por tipo", "Exportação em CSV"]} />
  ),
});
