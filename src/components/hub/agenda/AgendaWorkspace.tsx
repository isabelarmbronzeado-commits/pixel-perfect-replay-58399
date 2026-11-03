import { StatusBadge } from "@/components/hub/StatusBadge";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  AlarmClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAgenda } from "@/hooks/use-agenda";
import { useRelogioSP } from "@/hooks/use-prazos";
import {
  ocorreNoDia,
  ordenarCompromissos,
  semanaAgenda,
  gradeMesAgenda,
  mudarMesAgenda,
  linkSeguro,
  lembreteCompromisso,
  erroAgenda,
  TIPO_COMPROMISSO,
  STATUS_COMPROMISSO,
  type Compromisso,
} from "@/lib/agenda";
import { somarDias } from "@/lib/prazos";
import { normalizarBusca } from "@/lib/processos";
import { formatarData } from "@/lib/documento";
import { Button, inputCls } from "@/components/hub/forms";
import { Empty, PageHeader, Panel } from "@/components/hub/kit";
import { CompromissoEditor } from "./CompromissoEditor";
type Vista = "mes" | "semana" | "dia" | "lista";
export function AgendaWorkspace({
  processoId,
  compromissoInicial,
}: {
  processoId?: string;
  compromissoInicial?: string | undefined;
}) {
  const qc = useQueryClient();
  const q = useAgenda();
  const agora = useRelogioSP();
  const [dia, setDia] = useState(agora.dia);
  const [vista, setVista] = useState<Vista>(processoId ? "lista" : "mes");
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("agendado");
  const [tipo, setTipo] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [editor, setEditor] = useState<{ c: Compromisso | null; dia?: string } | null>(null);
  const inicial = useRef<string | null>(null);
  useEffect(() => {
    if (!compromissoInicial || inicial.current === compromissoInicial || !q.data) return;
    const c = q.data.find((c) => c.id === compromissoInicial);
    inicial.current = compromissoInicial;
    if (c) {
      setDia(c.inicio_data);
      setEditor({ c });
    }
  }, [compromissoInicial, q.data]);
  const alterar = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Compromisso["status"] }) => {
      const { data, error } = await supabase
        .from("compromissos")
        .update({ status })
        .eq("id", id)
        .select("id")
        .single();
      if (error || !data) throw error ?? new Error("Registro indisponível");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["agenda"] });
      toast.success("Status do compromisso atualizado.");
    },
    onError: (e) => toast.error(erroAgenda(e)),
  });
  const registros = (q.data ?? []).filter((c) => !processoId || c.processo_id === processoId);
  const pessoas = new Map(
    registros
      .filter((c) => c.responsavel_id)
      .map((c) => [
        c.responsavel_id!,
        c.profiles?.nome_completo || c.profiles?.email || "Sem nome",
      ]),
  );
  const termo = normalizarBusca(busca);
  const lista = registros
    .filter(
      (c) =>
        (!status || c.status === status) &&
        (!tipo || c.tipo === tipo) &&
        (!responsavel || c.responsavel_id === responsavel) &&
        (!termo ||
          normalizarBusca(
            [
              c.titulo,
              c.descricao,
              c.local,
              c.clientes?.nome,
              c.processos?.titulo,
              c.processos?.numero,
            ].join(" "),
          ).includes(termo)),
    )
    .sort(ordenarCompromissos);
  const eventosDia = (d: string) => lista.filter((c) => ocorreNoDia(c, d));
  const tituloPeriodo =
    vista === "mes"
      ? new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", {
          timeZone: "UTC",
          month: "long",
          year: "numeric",
        })
      : vista === "semana"
        ? `${formatarData(semanaAgenda(dia)[0]!)} a ${formatarData(semanaAgenda(dia)[6]!)}`
        : formatarData(dia);
  const mudar = (delta: number) =>
    setDia(
      vista === "mes"
        ? mudarMesAgenda(dia, delta)
        : somarDias(dia, delta * (vista === "semana" ? 7 : 1)),
    );
  function card(c: Compromisso) {
    const url = c.link ? linkSeguro(c.link) : null;
    return (
      <article key={c.id} className="space-y-2 rounded-md border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase text-copper">
            {TIPO_COMPROMISSO[c.tipo]}
          </span>
          <StatusBadge status={c.status}>{STATUS_COMPROMISSO[c.status]}</StatusBadge>
        </div>
        <h3 className="break-words text-lg font-semibold text-primary">{c.titulo}</h3>
        <p className="text-sm">
          {formatarData(c.inicio_data)}
          {c.dia_inteiro ? " · Dia inteiro" : ` · ${c.inicio_hora?.slice(0, 5)}`} —{" "}
          {formatarData(c.fim_data)}
          {!c.dia_inteiro ? ` · ${c.fim_hora?.slice(0, 5)}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          Responsável: {c.profiles?.nome_completo || c.profiles?.email || "Não definido"}
          {c.clientes ? ` · Cliente: ${c.clientes.nome}` : ""}
        </p>
        {c.local && <p className="break-words text-sm">Local: {c.local}</p>}
        {c.descricao && (
          <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
            {c.descricao}
          </p>
        )}
        {c.processos && (
          <Link
            className="inline-block text-sm text-copper underline"
            to={
              c.processos.arquivado || ["concluido", "encerrado"].includes(c.processos.status)
                ? "/arquivados"
                : "/processos"
            }
            search={{ processo: c.processos.id }}
          >
            {c.processos.numero || c.processos.titulo}
            {c.processos.arquivado ? " · Arquivado" : ""}
          </Link>
        )}
        {lembreteCompromisso(c, agora) && (
          <p className="flex items-center gap-1 text-xs font-medium text-copper">
            <AlarmClock className="h-4 w-4" />
            Lembrete ativo
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditor({ c })}>
            <Pencil className="h-4 w-4" />
            Editar
          </Button>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-input px-3 py-2 text-sm"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir reunião / audiência
            </a>
          )}
          {c.status === "agendado" ? (
            <>
              <Button
                disabled={alterar.isPending}
                onClick={() => alterar.mutate({ id: c.id, status: "realizado" })}
              >
                Marcar realizado
              </Button>
              <Button
                variant="danger"
                disabled={alterar.isPending}
                onClick={() =>
                  window.confirm("Cancelar este compromisso, mantendo o histórico?") &&
                  alterar.mutate({ id: c.id, status: "cancelado" })
                }
              >
                Cancelar
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              disabled={alterar.isPending}
              onClick={() => alterar.mutate({ id: c.id, status: "agendado" })}
            >
              Reagendar / reabrir
            </Button>
          )}
        </div>
      </article>
    );
  }
  const dias = gradeMesAgenda(dia);
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      {processoId ? (
        <div className="flex justify-end">
          <Button onClick={() => setEditor({ c: null, dia })}>
            <Plus className="h-4 w-4" />
            Novo compromisso
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Agenda"
          subtitle="Compromissos do escritório · America/Sao_Paulo"
          actions={
            <Button onClick={() => setEditor({ c: null, dia })}>
              <Plus className="h-4 w-4" />
              Novo compromisso
            </Button>
          }
        />
      )}
      {!processoId && (
        <p className="rounded-md bg-muted p-3 text-sm">
          Cadastros internos do hub. Para consultar os eventos da Agenda Jurídica no Google, use a
          aba Google Agenda acima.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Lembretes visuais enquanto o aplicativo estiver aberto; não há notificações por e-mail,
        WhatsApp ou celular nesta versão.
      </p>
      <Panel title="Calendário e compromissos">
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input
            aria-label="Buscar compromisso"
            className={inputCls}
            placeholder="Título, cliente ou processo…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          <select
            aria-label="Filtrar status da agenda"
            className={inputCls}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Todos os status</option>
            {Object.entries(STATUS_COMPROMISSO).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar tipo de compromisso"
            className={inputCls}
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
          >
            <option value="">Todos os tipos</option>
            {Object.entries(TIPO_COMPROMISSO).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar responsável da agenda"
            className={inputCls}
            value={responsavel}
            onChange={(e) => setResponsavel(e.target.value)}
          >
            <option value="">Todos os responsáveis</option>
            {[...pessoas].map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1" role="group" aria-label="Visualização da agenda">
            {[
              ["mes", "Mês"],
              ["semana", "Semana"],
              ["dia", "Dia"],
              ["lista", "Lista"],
            ].map(([id, label]) => (
              <Button
                key={id}
                variant={vista === id ? "primary" : "outline"}
                aria-pressed={vista === id}
                onClick={() => setVista(id as Vista)}
              >
                {label}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" aria-label="Período anterior" onClick={() => mudar(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" onClick={() => setDia(agora.dia)}>
              Hoje
            </Button>
            <Button variant="outline" aria-label="Próximo período" onClick={() => mudar(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <input
              aria-label="Data selecionada da agenda"
              type="date"
              className={`${inputCls} w-auto`}
              value={dia}
              onChange={(e) => e.target.value && setDia(e.target.value)}
            />
          </div>
        </div>
        {q.isPending ? (
          <p role="status">Carregando agenda…</p>
        ) : q.isError ? (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>{erroAgenda(q.error)} Os compromissos não puderam ser consultados.</p>
            <Button variant="outline" onClick={() => q.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <>
            <h3 className="mb-3 text-xl font-semibold capitalize text-primary">
              {vista === "lista"
                ? `Todos os registros desta seleção (${lista.length})`
                : tituloPeriodo}
            </h3>
            {vista === "mes" ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] table-fixed border-collapse text-sm">
                  <caption className="sr-only">Agenda mensal · {tituloPeriodo}</caption>
                  <thead>
                    <tr>
                      {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
                        <th
                          key={d}
                          scope="col"
                          className="border border-border p-2 text-xs text-muted-foreground"
                        >
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: 6 }, (_, semana) => (
                      <tr key={semana}>
                        {dias.slice(semana * 7, semana * 7 + 7).map((d) => {
                          const items = eventosDia(d);
                          return (
                            <td
                              key={d}
                              className={`h-28 border border-border p-1.5 align-top ${d.slice(0, 7) !== dia.slice(0, 7) ? "bg-muted/40" : ""}`}
                            >
                              <button
                                className={`mb-1 rounded px-2 py-1 text-xs font-medium ${d === agora.dia ? "bg-copper text-copper-foreground" : "hover:bg-muted"}`}
                                aria-label={`Ver dia ${formatarData(d)}`}
                                onClick={() => {
                                  setDia(d);
                                  setVista("dia");
                                }}
                              >
                                {Number(d.slice(8, 10))}
                              </button>
                              <div className="space-y-1">
                                {items.slice(0, 3).map((c) => (
                                  <button
                                    key={c.id}
                                    aria-label={`Editar ${c.titulo}`}
                                    onClick={() => setEditor({ c })}
                                    className={`block w-full rounded border border-border bg-muted/60 px-1 py-1 text-left text-xs hover:bg-accent ${c.status === "cancelado" ? "line-through opacity-60" : ""}`}
                                  >
                                    <span className="font-medium">
                                      {c.dia_inteiro
                                        ? "Dia inteiro"
                                        : c.inicio_data === d
                                          ? c.inicio_hora?.slice(0, 5)
                                          : "Continua"}
                                    </span>
                                    <span className="ml-1 break-words">{c.titulo}</span>
                                  </button>
                                ))}
                                {items.length > 3 && (
                                  <button
                                    className="text-xs text-copper underline"
                                    onClick={() => {
                                      setDia(d);
                                      setVista("dia");
                                    }}
                                  >
                                    +{items.length - 3} compromisso(s)
                                  </button>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : vista === "semana" ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {semanaAgenda(dia).map((d) => (
                  <section
                    key={d}
                    className="space-y-2 rounded-md border border-border bg-muted/20 p-3"
                  >
                    <button
                      className="font-medium text-copper underline"
                      onClick={() => {
                        setDia(d);
                        setVista("dia");
                      }}
                    >
                      {new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", {
                        timeZone: "UTC",
                        weekday: "short",
                        day: "2-digit",
                        month: "2-digit",
                      })}
                      {d === agora.dia ? " · Hoje" : ""}
                    </button>
                    {eventosDia(d).length ? (
                      eventosDia(d).map((c) => (
                        <button
                          key={c.id}
                          className="block w-full rounded-md border border-border bg-card p-2 text-left text-sm"
                          onClick={() => setEditor({ c })}
                        >
                          <strong className="block text-xs text-copper">
                            {c.dia_inteiro ? "Dia inteiro" : c.inicio_hora?.slice(0, 5)}
                          </strong>
                          {c.titulo}
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Sem compromisso nesta seleção.
                      </p>
                    )}
                  </section>
                ))}
              </div>
            ) : (vista === "dia" ? eventosDia(dia) : lista).length ? (
              <div className="grid gap-3 xl:grid-cols-2">
                {(vista === "dia" ? eventosDia(dia) : lista).map(card)}
              </div>
            ) : (
              <Empty
                icon={CalendarDays}
                title="Nenhum compromisso nesta seleção"
                text="Cadastre um compromisso ou altere a data e os filtros."
              />
            )}
          </>
        )}
      </Panel>
      {editor && (
        <CompromissoEditor
          compromisso={editor.c}
          {...(editor.dia ? { dia: editor.dia } : {})}
          {...(processoId ? { processoId } : {})}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
