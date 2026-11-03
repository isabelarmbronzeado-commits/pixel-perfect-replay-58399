import { Link } from "@tanstack/react-router";
import { usePrazos, useRelogioSP } from "@/hooks/use-prazos";
import { useProcessos } from "@/hooks/use-processos";
import { resumoPrazos, prazoVencido, erroPrazos, STATUS_PRAZO, PRIORIDADE } from "@/lib/prazos";
import { estaArquivado } from "@/lib/processos";
import { formatarData } from "@/lib/documento";
import { Button } from "@/components/hub/forms";
import { StatusBadge } from "@/components/hub/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export function PrazosHoje({ onClose }: { onClose: () => void }) {
  const prazos = usePrazos();
  const processos = useProcessos();
  const agora = useRelogioSP();
  const hoje = resumoPrazos(prazos.data ?? [], agora).hoje;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Prazos e tarefas de hoje · {formatarData(agora.dia)}</DialogTitle>
          <DialogDescription>
            Pendências abertas com vencimento hoje, inclusive as cujo horário já passou. Horários de
            São Paulo. Concluídos e cancelados ficam disponíveis no controle completo.
          </DialogDescription>
        </DialogHeader>
        {prazos.isPending ? (
          <p role="status">Carregando prazos de hoje…</p>
        ) : prazos.isError ? (
          <div role="alert" className="space-y-2 text-sm">
            <p>{erroPrazos(prazos.error)} Não foi possível consultar os prazos do dia.</p>
            <Button variant="outline" onClick={() => prazos.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : !hoje.length ? (
          <p className="rounded-md bg-muted p-4 text-sm">
            Nenhum prazo ou tarefa em aberto com vencimento hoje.
          </p>
        ) : (
          <>
            {processos.isError && (
              <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm">
                <p>
                  Os prazos foram carregados, mas não foi possível consultar os clientes vinculados
                  aos processos.
                </p>
                <Button variant="outline" onClick={() => processos.refetch()}>
                  Recarregar clientes e processos
                </Button>
              </div>
            )}
            <ul className="space-y-4">
              {hoje.map((p) => {
                const processo = processos.data?.find((v) => v.id === p.processo_id);
                const clientes = processo?.processo_clientes
                  .map((c) => c.clientes?.nome)
                  .filter(Boolean)
                  .join(", ");
                return (
                  <li
                    key={p.id}
                    className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="min-w-0 break-words text-lg font-semibold text-primary">
                        {p.titulo}
                      </h3>
                      <StatusBadge status={p.status}>{STATUS_PRAZO[p.status]}</StatusBadge>
                    </div>
                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="font-medium">Número do processo</dt>
                        <dd className="break-words">
                          {p.processo_id
                            ? processo?.numero || p.processos?.numero || "Sem número informado"
                            : "Tarefa sem processo vinculado"}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium">Cliente(s)</dt>
                        <dd className="break-words">
                          {!p.processo_id
                            ? "Sem processo vinculado"
                            : processos.isPending
                              ? "Carregando clientes…"
                              : processos.isError
                                ? "Consulta indisponível"
                                : !processo
                                  ? "Processo indisponível"
                                  : clientes || "Nenhum cliente vinculado ao processo"}
                        </dd>
                      </div>
                      {p.processo_id && (
                        <div>
                          <dt className="font-medium">Processo</dt>
                          <dd className="break-words">
                            {processo?.titulo || p.processos?.titulo || "Não disponível"}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt className="font-medium">Vencimento</dt>
                        <dd
                          className={prazoVencido(p, agora) ? "font-semibold text-destructive" : ""}
                        >
                          {formatarData(p.data_vencimento)} ·{" "}
                          {p.hora_vencimento?.slice(0, 5) || "Dia inteiro"}
                          {prazoVencido(p, agora) ? " · Horário vencido" : ""}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium">Responsável</dt>
                        <dd className="break-words">
                          {p.profiles?.nome_completo || p.profiles?.email || "Não definido"}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium">Tipo e prioridade</dt>
                        <dd>
                          {p.tipo === "prazo" ? "Prazo processual" : "Tarefa interna"} ·{" "}
                          {PRIORIDADE[p.prioridade]}
                        </dd>
                      </div>
                      {processo?.area && (
                        <div>
                          <dt className="font-medium">Área</dt>
                          <dd>{processo.area}</dd>
                        </div>
                      )}
                      {(processo?.tribunal || processo?.vara) && (
                        <div>
                          <dt className="font-medium">Tribunal / vara</dt>
                          <dd className="break-words">
                            {[processo.tribunal, processo.vara].filter(Boolean).join(" · ")}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {p.descricao && (
                      <div className="rounded-md bg-muted p-3 text-sm">
                        <p className="font-medium">Descrição / orientações</p>
                        <p className="mt-1 whitespace-pre-wrap break-words">{p.descricao}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3 text-sm">
                      <Link
                        to="/prazos"
                        search={{ prazo: p.id }}
                        className="font-medium text-copper underline"
                      >
                        Abrir / editar prazo
                      </Link>
                      {p.processo_id && (
                        <Link
                          to={
                            processo
                              ? estaArquivado(processo)
                                ? "/arquivados"
                                : "/processos"
                              : p.processos?.arquivado
                                ? "/arquivados"
                                : "/processos"
                          }
                          search={{ processo: p.processo_id }}
                          className="font-medium text-copper underline"
                        >
                          Abrir processo
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <Link to="/prazos" className="text-sm font-medium text-copper underline">
            Ver todos os prazos e tarefas →
          </Link>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
