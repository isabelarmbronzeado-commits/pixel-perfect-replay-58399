import { StatusBadge } from "@/components/hub/StatusBadge";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ListChecks } from "lucide-react";
import { usePrazos, useRelogioSP } from "@/hooks/use-prazos";
import { resumoPrazos, prazoVencido, erroPrazos, STATUS_PRAZO } from "@/lib/prazos";
import { formatarData } from "@/lib/documento";
import { Button } from "@/components/hub/forms";
import { Empty } from "@/components/hub/kit";
export function PrazosResumo() {
  const q = usePrazos();
  const agora = useRelogioSP();
  if (q.isPending) return <p role="status">Carregando pendências…</p>;
  if (q.isError)
    return (
      <div role="alert" className="space-y-2 text-sm text-destructive">
        <p>{erroPrazos(q.error)}</p>
        <Button variant="outline" onClick={() => q.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  const resumo = resumoPrazos(q.data, agora);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-md border border-border p-2">
          <strong className="block text-lg text-destructive">{resumo.vencidos.length}</strong>
          Vencidos
        </div>
        <div className="rounded-md border border-border p-2">
          <strong className="block text-lg">{resumo.hoje.length}</strong>Hoje
        </div>
        <div className="rounded-md border border-border p-2">
          <strong className="block text-lg">{resumo.proximos.length}</strong>Próximos 7 dias
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Hoje inclui os registros já vencidos neste dia. Próximos sete dias começa amanhã. Contagens
        incluem tarefas internas.
      </p>
      {!resumo.abertos.length ? (
        <Empty
          icon={ListChecks}
          title="Nenhuma pendência aberta"
          text="Prazos e tarefas concluídos ou cancelados continuam disponíveis no módulo."
        />
      ) : (
        <ul className="divide-y divide-border">
          {resumo.abertos.slice(0, 8).map((p) => (
            <li key={p.id} className="py-3 text-sm">
              <Link
                to="/prazos"
                search={{ prazo: p.id }}
                className="font-medium text-copper underline"
              >
                {p.titulo}
              </Link>
              <p
                className={
                  prazoVencido(p, agora)
                    ? "flex items-center gap-1 text-destructive"
                    : "text-muted-foreground"
                }
              >
                {prazoVencido(p, agora) && <AlertTriangle className="h-3.5 w-3.5" />}
                {formatarData(p.data_vencimento)} ·{" "}
                {p.hora_vencimento?.slice(0, 5) || "Dia inteiro"} ·{" "}
                <StatusBadge status={p.status}>{STATUS_PRAZO[p.status]}</StatusBadge>
              </p>
              <p className="text-xs text-muted-foreground">
                {p.profiles?.nome_completo || "Sem responsável definido"}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Link to="/prazos" className="inline-block text-sm font-medium text-copper underline">
        Abrir controle de prazos →
      </Link>
    </div>
  );
}
