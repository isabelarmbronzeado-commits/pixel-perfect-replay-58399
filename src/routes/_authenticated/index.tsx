import { PrazosHoje } from "@/components/hub/prazos/PrazosHoje";
import { AgendaResumo } from "@/components/hub/agenda/AgendaResumo";
import { CompromissoEditor } from "@/components/hub/agenda/CompromissoEditor";
import { useFinanceiro } from "@/hooks/use-financeiro";
import { useProfile } from "@/hooks/use-profile";
import { resumoFinanceiro, moeda } from "@/lib/financeiro";
import { LancamentoEditor } from "@/components/hub/financeiro/LancamentoEditor";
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
} from "lucide-react";
import { PageHeader, Panel, Stat } from "@/components/hub/kit";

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
  const financeiro = useFinanceiro();
  const perfil = useProfile();
  const [novoLancamento, setNovoLancamento] = useState(false);
  const prazos = usePrazos();
  const agora = useRelogioSP();
  const financeiroMes = resumoFinanceiro(
    financeiro.data ?? [],
    { inicio: `${agora.dia.slice(0, 7)}-01`, fim: agora.dia },
    agora.dia,
  );
  const valorFinanceiro = (centavos: number) =>
    !perfil.data?.profile?.id
      ? "Restrito"
      : financeiro.isError
        ? "Indisponível"
        : financeiro.isPending
          ? "…"
          : moeda(centavos);
  const resumo = resumoPrazos(prazos.data ?? [], agora);
  const [novoCompromisso, setNovoCompromisso] = useState(false);
  const [prazosHojeAbertos, setPrazosHojeAbertos] = useState(false);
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
            <Button variant="outline" onClick={() => setNovoCompromisso(true)}>
              <CalendarPlus className="h-4 w-4" />
              Novo compromisso
            </Button>
            <Button variant="outline" onClick={() => setNovoPrazo(true)}>
              <ListPlus className="h-4 w-4" />
              Novo prazo / tarefa
            </Button>
            {perfil.data?.profile?.id && (
              <Button variant="copper" onClick={() => setNovoLancamento(true)}>
                <ReceiptText className="h-4 w-4" />
                Novo lançamento
              </Button>
            )}
            <Link to="/financeiro" className="rounded-md border border-input px-3.5 py-2 text-sm">
              Financeiro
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
          emphasis
          onClick={() => setPrazosHojeAbertos(true)}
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
          value={valorFinanceiro(financeiroMes.recebido)}
          hint="Honorários efetivamente recebidos"
          icon={Banknote}
          tone="copper"
        />
        <Stat
          label="Honorários a receber"
          value={valorFinanceiro(financeiroMes.aReceber)}
          hint="Todos os vencimentos · saldo aberto"
          icon={Hourglass}
        />
        <Stat
          label="Honorários vencidos"
          value={valorFinanceiro(financeiroMes.vencido)}
          hint="Saldo aberto anterior a hoje"
          icon={AlertTriangle}
          tone="danger"
        />
      </div>

      {prazosHojeAbertos && <PrazosHoje onClose={() => setPrazosHojeAbertos(false)} />}
      {novoCompromisso && (
        <CompromissoEditor compromisso={null} onClose={() => setNovoCompromisso(false)} />
      )}
      {novoLancamento && <LancamentoEditor onClose={() => setNovoLancamento(false)} />}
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
          <AgendaResumo />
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
