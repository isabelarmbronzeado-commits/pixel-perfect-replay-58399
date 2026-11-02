import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";
import { Btn, Empty, PageHeader, Panel, Pending } from "./kit";

export function ModulePage({ title, subtitle, icon, newLabel, emptyTitle, emptyText, sections }: {
  title: string; subtitle: string; icon: LucideIcon; newLabel?: string;
  emptyTitle: string; emptyText: string; sections: string[];
}) {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader title={title} subtitle={subtitle} actions={newLabel ? <Btn icon={Plus}>{newLabel}</Btn> : undefined} />
      <Pending>Etapa 1 (estrutura visual). O cadastro e os dados reais serão ativados na etapa de login e banco de dados.</Pending>
      <Panel title="Registros">
        <Empty icon={icon} title={emptyTitle} text={emptyText} />
      </Panel>
      <Panel title="Recursos previstos neste módulo">
        <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
          {sections.map((s) => (
            <li key={s} className="flex gap-2"><span className="text-copper">—</span>{s}</li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
