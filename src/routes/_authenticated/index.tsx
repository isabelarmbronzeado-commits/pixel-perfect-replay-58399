import { useState } from "react";
import { usePrazos, useRelogioSP } from "@/hooks/use-prazos";
import { resumoPrazos } from "@/lib/prazos";
import { PrazosResumo } from "@/components/hub/prazos/PrazosResumo";
import { PrazoEditor } from "@/components/hub/prazos/PrazoEditor";
import { useProcessos } from "@/hooks/use-processos";
import { estaArquivado } from "@/lib/processos";
import { ProcessosWorkspace } from "@/components/hub/processos/ProcessosWorkspace";
import { ProcessoEditor } from "@/components/hub/processos/ProcessoEditor";
import { Button } from "@/components/hub/forms";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Scale,
  AlarmClock,
  CalendarRange,
  Banknote,
  Hourglass,
  AlertTriangle,
  Plus,
  UserPlus,
  CalendarPlus,
  ListPlus,
  ReceiptText,
  CalendarDays,
  ListChecks,
  Unplug,
} from "lucide-react";
import { Empty, PageHeader, Panel, Stat } from "@/components/hub/kit";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Visão geral · Bronzeado Advocacia | Hub" },
      {
        name: "description",
        content: "Central de trabalho do escritório: processos, prazos, agenda e honorários.",
      },
      { property: "og:title", content: "Visão geral · Bronzeado Advocacia | Hub" },
      {
        property: "og:description",
        content: "Central de trabalho do escritório: processos, prazos, agenda e honorários.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const processos = useProcessos();
  const prazos = usePrazos();
  const agora = useRelogioSP();
  const resumo = resumoPrazos(prazos.data ?? [], agora);
  const [novoPrazo, setNovoPrazo] = useState(false);
  const [novoProcesso, setNovoProcesso] = useState(false);
  const ativos = processos.data?.filter((p) => !estaArquivado(p)).length;
  const today = new Date().toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Visão geral"
        subtitle={today.charAt(0).toUpperCase() + today.slice(1)}
        actions={
          <>
            <Button onClick={() => setNovoProcesso(true)}>
              <Plus className="h-4 w-4" />
              Novo processo
            </Button>
            <Link
              to="/clientes"
              className="inline-flex items-center gap-2 rounded-md border border-input px-3.5 py-2 text-sm font-medium"
            >
              <UserPlus className="h-4 w-4" />
              Clientes / novo cadastro
            </Link>
            <Link to="/agenda" className="rounded-md border border-input px-3.5 py-2 text-sm">
              Agenda (em construção)
            </Link>
            <Button variant="outline" onClick={() => setNovoPrazo(true)}>
              <ListPlus className="h-4 w-4" />
              Novo prazo / tarefa
            </Button>
            <Link to="/financeiro" className="rounded-md border border-input px-3.5 py-2 text-sm">
              Financeiro (em construção)
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <Stat
          label="Processos ativos"
          value={processos.isError ? "Indisponível" : ativos === undefined ? "…" : String(ativos)}
          icon={Scale}
        />
        <Stat
          label="Prazos e tarefas hoje"
          value={
            prazos.isError ? "Indisponível" : prazos.isPending ? "…" : String(resumo.hoje.length)
          }
          hint="Pendências com vencimento hoje"
          icon={AlarmClock}
        />
        <Stat
          label="Próximos 7 dias"
          value={
            prazos.isError
              ? "Indisponível"
              : prazos.isPending
                ? "…"
                : String(resumo.proximos.length)
          }
          hint="Após hoje · prazos e tarefas abertos"
          icon={CalendarRange}
        />
        <Stat
          label="Recebido no mês"
          value="—"
          hint="Módulo em construção"
          icon={Banknote}
          tone="copper"
        />
        <Stat label="A receber" value="—" hint="Módulo em construção" icon={Hourglass} />
        <Stat
          label="Financeiro vencido"
          value="—"
          hint="Módulo em construção"
          icon={AlertTriangle}
          tone="danger"
        />
      </div>

      {novoPrazo && <PrazoEditor prazo={null} onClose={() => setNovoPrazo(false)} />}
      <ProcessosWorkspace dashboard />
      {novoProcesso && (
        <ProcessoEditor
          processo={null}
          onClose={() => setNovoProcesso(false)}
          onSaved={() => setNovoProcesso(false)}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Agenda"
          action={
            <Link to="/agenda" className="text-sm font-medium text-copper hover:underline">
              Abrir agenda completa →
            </Link>
          }
        >
          <div className="mb-4 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
            <Unplug className="h-4 w-4 text-warning" />
            <span>
              <strong>Google Agenda: conexão pendente.</strong> A autorização será configurada na
              etapa 6.
            </span>
          </div>
          <Empty
            icon={CalendarDays}
            title="Agenda em construção"
            text="Ainda não consultamos compromissos. A ausência de registros nesta tela não indica que sua agenda esteja livre."
          />
        </Panel>

        <Panel
          title="Prazos"
          action={
            <Link to="/prazos" className="text-sm font-medium text-copper hover:underline">
              Ver todos →
            </Link>
          }
        >
          <PrazosResumo />
        </Panel>
      </div>
    </div>
  );
}
