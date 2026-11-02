import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Scale, AlarmClock, CalendarRange, Banknote, Hourglass, AlertTriangle, Plus,
  UserPlus, CalendarPlus, ListPlus, ReceiptText, CalendarDays, ListChecks, Unplug,
} from "lucide-react";
import { Btn, Empty, PageHeader, Panel, Stat } from "@/components/hub/kit";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Visão geral · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Central de trabalho do escritório: processos, prazos, agenda e honorários." },
      { property: "og:title", content: "Visão geral · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Central de trabalho do escritório: processos, prazos, agenda e honorários." },
    ],
  }),
  component: Dashboard,
});

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const today = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });

const COLS = ["Nº do processo", "Cliente", "Parte contrária", "Área", "Tribunal / vara", "Responsável", "Status", "Próximo prazo"];

function Dashboard() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Visão geral"
        subtitle={today.charAt(0).toUpperCase() + today.slice(1)}
        actions={
          <>
            <Btn icon={Plus}>Novo processo</Btn>
            <Btn variant="outline" icon={UserPlus}>Novo cliente</Btn>
            <Btn variant="outline" icon={CalendarPlus}>Novo compromisso</Btn>
            <Btn variant="outline" icon={ListPlus}>Novo prazo</Btn>
            <Btn variant="copper" icon={ReceiptText}>Novo lançamento</Btn>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <Stat label="Processos ativos" value="0" icon={Scale} />
        <Stat label="Prazos hoje" value="0" icon={AlarmClock} />
        <Stat label="Próximos 7 dias" value="0" icon={CalendarRange} />
        <Stat label="Recebido no mês" value={brl(0)} icon={Banknote} tone="copper" />
        <Stat label="A receber" value={brl(0)} icon={Hourglass} />
        <Stat label="Vencido" value={brl(0)} icon={AlertTriangle} tone="danger" />
      </div>

      <Panel title="Processos ativos">
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <input placeholder="Pesquisar…" className="rounded-md border border-input bg-background px-3 py-2 text-sm lg:col-span-1" />
          {["Cliente", "Responsável", "Área", "Status"].map((f) => (
            <select key={f} className="rounded-md border border-input bg-background px-3 py-2 text-sm text-muted-foreground" defaultValue="">
              <option value="">{f}: todos</option>
            </select>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                {COLS.map((c) => <th key={c} className="px-3 py-2 font-medium">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr><td colSpan={COLS.length} className="py-4">
                <Empty icon={Scale} title="Nenhum processo ativo" text="Cadastre o primeiro processo para acompanhá-lo aqui." action={<Btn icon={Plus}>Novo processo</Btn>} />
              </td></tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Agenda"
          action={<Link to="/agenda" className="text-sm font-medium text-copper hover:underline">Abrir agenda completa →</Link>}
        >
          <div className="mb-4 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
            <Unplug className="h-4 w-4 text-warning" />
            <span><strong>Google Agenda: conexão pendente.</strong> A autorização será configurada na etapa 6.</span>
          </div>
          <Empty icon={CalendarDays} title="Nenhum compromisso hoje" text="Audiências, reuniões e atendimentos aparecerão aqui com horário e responsável." />
        </Panel>

        <Panel title="Prazos" action={<Link to="/prazos" className="text-sm font-medium text-copper hover:underline">Ver todos →</Link>}>
          <div className="mb-4 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-md border border-destructive/30 py-2"><AlertTriangle className="mx-auto mb-1 h-4 w-4 text-destructive" />Vencidos: 0</div>
            <div className="rounded-md border border-warning/40 py-2"><AlarmClock className="mx-auto mb-1 h-4 w-4 text-warning" />Hoje: 0</div>
            <div className="rounded-md border border-border py-2"><CalendarRange className="mx-auto mb-1 h-4 w-4 text-primary" />Próximos: 0</div>
          </div>
          <Empty icon={ListChecks} title="Nenhum prazo pendente" text="Prazos vencidos, de hoje e próximos aparecerão com responsável e processo." />
        </Panel>
      </div>
    </div>
  );
}
