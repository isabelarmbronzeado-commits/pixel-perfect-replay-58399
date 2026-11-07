import { useAcesso } from "@/hooks/use-acesso";
import { bancoPrivado, podeEditarRegistro } from "@/lib/acesso-privado";
import { enviarCompromissoGoogle } from "@/lib/agenda-unificada.functions";
import { StatusBadge } from "@/components/hub/StatusBadge";
import { statusClasses } from "@/lib/status";
import { toast } from "sonner";
import { erroAgenda } from "@/lib/agenda";
import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@tanstack/react-router";
import {
  AlarmClock,
  AlertTriangle,
  CalendarDays,
  Check,
  Clock,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import { usePrazos, useRelogioSP, useStatusPrazo } from "@/hooks/use-prazos";
import {
  prazoAberto,
  ordenarPrazos,
  situacaoPrazo,
  lembreteAtivo,
  erroPrazos,
  STATUS_PRAZO,
  PRIORIDADE,
  type Prazo,
} from "@/lib/prazos";
import { normalizarBusca } from "@/lib/processos";
import { formatarData } from "@/lib/documento";
import { Empty, PageHeader, Panel } from "@/components/hub/kit";
import { Button, inputCls } from "@/components/hub/forms";
import { PrazoEditor } from "./PrazoEditor";

export function PrazosWorkspace({
  processoId,
  readOnly = false,
  prazoInicial,
}: {
  processoId?: string;
  readOnly?: boolean;
  prazoInicial?: string | undefined;
}) {
  const acesso = useAcesso();
  const qc = useQueryClient();
  const adicionarAgenda = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("agenda_criar_do_prazo", { p_prazo: id });
      if (error) throw error;
      if (!acesso.data?.google)
        return { ok: true as const, mensagem: "Compromisso incluído na sua agenda do hub." };
      const r = await enviarCompromissoGoogle({ data: { id: data } });
      if (!r.ok) throw new Error(r.mensagem);
      return r;
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["google-agenda"] });
      qc.invalidateQueries({ queryKey: ["agenda-vinculos"] });
      qc.invalidateQueries({ queryKey: ["agenda"] });
      toast.success(r.mensagem);
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: ["agenda"] });
      qc.invalidateQueries({ queryKey: ["agenda-vinculos"] });
      toast.error(e instanceof Error ? e.message : erroAgenda(e));
    },
  });
  const q = usePrazos();
  const agora = useRelogioSP();
  const alterar = useStatusPrazo();
  const [editor, setEditor] = useState<{ prazo: Prazo | null } | null>(null);
  const abertoInicial = useRef<string | null>(null);
  useEffect(() => {
    if (!prazoInicial || prazoInicial === abertoInicial.current || !q.data) return;
    const encontrado = q.data.find((p) => p.id === prazoInicial);
    abertoInicial.current = prazoInicial;
    if (encontrado && podeEditarRegistro(encontrado, acesso.data?.id))
      setEditor({ prazo: encontrado });
  }, [prazoInicial, q.data]);
  const autores = useQuery({
    queryKey: ["autores-historico"],
    queryFn: async () => {
      const { data, error } = await bancoPrivado(supabase).rpc("hub_equipe", {});
      if (error) throw error;
      return data;
    },
  });
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("abertos");
  const [vencimento, setVencimento] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [processo, setProcesso] = useState("");
  const [tipo, setTipo] = useState("");
  const [quadro, setQuadro] = useState(false);
  const registros = (q.data ?? []).filter((p) => !processoId || p.processo_id === processoId);
  const termo = normalizarBusca(busca);
  const lista = registros
    .filter(
      (p) =>
        (!termo ||
          normalizarBusca(
            [p.titulo, p.descricao, p.processos?.titulo, p.processos?.numero].join(" "),
          ).includes(termo)) &&
        (!status || (status === "abertos" ? prazoAberto(p) : p.status === status)) &&
        (!vencimento ||
          (vencimento === "hoje"
            ? prazoAberto(p) && p.data_vencimento === agora.dia
            : situacaoPrazo(p, agora) === vencimento)) &&
        (!responsavel || p.responsavel_id === responsavel) &&
        (!processo || p.processo_id === processo) &&
        (!tipo || p.tipo === tipo),
    )
    .sort(ordenarPrazos);
  const pessoas = new Map(
    registros
      .filter((p) => p.responsavel_id)
      .map((p) => [
        p.responsavel_id!,
        p.profiles?.nome_completo || p.profiles?.email || "Responsável sem nome",
      ]),
  );
  const processos = new Map(
    registros
      .filter((p) => p.processo_id)
      .map((p) => [
        p.processo_id!,
        p.processos?.numero || p.processos?.titulo || "Processo sem título",
      ]),
  );
  function card(p: Prazo) {
    const situacao = situacaoPrazo(p, agora);
    const autor = autores.data?.find((a) => a.id === p.concluido_por);
    return (
      <article key={p.id} className="space-y-3 rounded-md border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase text-muted-foreground">
            {p.tipo === "prazo" ? "Prazo processual" : "Tarefa interna"} ·{" "}
            {PRIORIDADE[p.prioridade]}
          </span>
          <StatusBadge status={p.status}>{STATUS_PRAZO[p.status]}</StatusBadge>
        </div>
        <h3 className="break-words text-lg font-semibold text-primary">{p.titulo}</h3>
        <p
          className={`flex items-center gap-2 text-sm ${situacao === "vencido" ? "font-semibold text-destructive" : "text-foreground"}`}
        >
          {situacao === "vencido" ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CalendarDays className="h-4 w-4 shrink-0" />
          )}
          {formatarData(p.data_vencimento)} · {p.hora_vencimento?.slice(0, 5) || "Dia inteiro"}
          {situacao === "vencido"
            ? " · Vencido"
            : p.data_vencimento === agora.dia && prazoAberto(p)
              ? " · Hoje"
              : ""}
        </p>
        {p.processos && (
          <p className="text-sm">
            <Link
              to={
                p.processos.arquivado || ["concluido", "encerrado"].includes(p.processos.status)
                  ? "/arquivados"
                  : "/processos"
              }
              search={{ processo: p.processos.id }}
              className="text-copper underline"
            >
              {p.processos.numero || p.processos.titulo}
            </Link>
            {p.processos.arquivado && (
              <span className="text-xs text-muted-foreground">
                {" "}
                · Processo arquivado; pendência preservada
              </span>
            )}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Responsável: {p.profiles?.nome_completo || p.profiles?.email || "Não definido"}
        </p>
        {p.descricao && <p className="whitespace-pre-wrap break-words text-sm">{p.descricao}</p>}
        {lembreteAtivo(p, agora) && (
          <p className="flex items-center gap-1 text-xs font-medium text-copper">
            <AlarmClock className="h-4 w-4" />
            Lembrete ativo
          </p>
        )}
        {p.concluido_em && (
          <p className="text-xs text-muted-foreground">
            Conclusão registrada em{" "}
            {new Date(p.concluido_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} ·
            Por {autor?.nome_completo || "" || "usuário registrado"}.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={alterar.isPending || !podeEditarRegistro(p, acesso.data?.id)}
            aria-label={`Editar ${p.titulo}`}
            onClick={() => setEditor({ prazo: p })}
          >
            <Pencil className="h-4 w-4" />
            Editar
          </Button>
          {prazoAberto(p) ? (
            <>
              <Button
                variant="outline"
                disabled={adicionarAgenda.isPending || !podeEditarRegistro(p, acesso.data?.id)}
                onClick={() => adicionarAgenda.mutate(p.id)}
              >
                <CalendarDays className="h-4 w-4" />
                Adicionar à agenda
              </Button>
              <Button
                disabled={alterar.isPending || !podeEditarRegistro(p, acesso.data?.id)}
                onClick={() => alterar.mutate({ id: p.id, status: "concluido" })}
              >
                <Check className="h-4 w-4" />
                Concluir
              </Button>
              {p.status === "pendente" && (
                <Button
                  variant="outline"
                  disabled={alterar.isPending || !podeEditarRegistro(p, acesso.data?.id)}
                  onClick={() => alterar.mutate({ id: p.id, status: "em_andamento" })}
                >
                  <Clock className="h-4 w-4" />
                  Iniciar
                </Button>
              )}
            </>
          ) : (
            <Button
              variant="outline"
              disabled={alterar.isPending || !podeEditarRegistro(p, acesso.data?.id)}
              onClick={() => alterar.mutate({ id: p.id, status: "pendente" })}
            >
              <RotateCcw className="h-4 w-4" />
              Reabrir
            </Button>
          )}
        </div>
      </article>
    );
  }
  const conteudo = (
    <>
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <input
          className={inputCls}
          aria-label="Buscar prazo ou tarefa"
          placeholder="Título ou processo…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <select
          aria-label="Filtrar status"
          className={inputCls}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="abertos">Pendências abertas</option>
          <option value="">Todos os status</option>
          {Object.entries(STATUS_PRAZO).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrar vencimento"
          className={inputCls}
          value={vencimento}
          onChange={(e) => setVencimento(e.target.value)}
        >
          <option value="">Todos os vencimentos</option>
          <option value="vencido">Vencidos e pendentes</option>
          <option value="hoje">Hoje (inclui vencidos hoje)</option>
          <option value="proximo">Próximos sete dias, após hoje</option>
          <option value="futuro">Após sete dias</option>
        </select>
        {!processoId && (
          <select
            aria-label="Filtrar processo"
            className={inputCls}
            value={processo}
            onChange={(e) => setProcesso(e.target.value)}
          >
            <option value="">Todos os processos</option>
            {[...processos].map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Filtrar responsável"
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
        <select
          aria-label="Filtrar tipo"
          className={inputCls}
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
        >
          <option value="">Prazos e tarefas</option>
          <option value="prazo">Prazos processuais</option>
          <option value="tarefa">Tarefas internas</option>
        </select>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button
          variant={!quadro ? "primary" : "outline"}
          aria-pressed={!quadro}
          onClick={() => setQuadro(false)}
        >
          Lista
        </Button>
        <Button
          variant={quadro ? "primary" : "outline"}
          aria-pressed={quadro}
          onClick={() => setQuadro(true)}
        >
          Quadro por status
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setBusca("");
            setStatus("");
            setVencimento("");
            setResponsavel("");
            setProcesso("");
            setTipo("");
          }}
        >
          Limpar filtros / ver todos
        </Button>
      </div>
      {q.isPending ? (
        <p role="status">Carregando prazos…</p>
      ) : q.isError ? (
        <div role="alert" className="space-y-2 text-sm text-destructive">
          <p>
            {erroPrazos(q.error)} A ausência de dados aqui não significa que não existam pendências.
          </p>
          <Button variant="outline" onClick={() => q.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : !lista.length ? (
        <Empty
          icon={ListChecks}
          title="Nenhum registro nesta seleção"
          text="Cadastre um prazo ou tarefa, ou altere os filtros para consultar registros concluídos e cancelados."
        />
      ) : quadro ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(STATUS_PRAZO).map(([id, label]) => (
            <section key={id} className={`rounded-md border p-3 ${statusClasses(id)}`}>
              <h3 className="mb-3 font-semibold">
                {label} ({lista.filter((p) => p.status === id).length})
              </h3>
              <div className="space-y-3">{lista.filter((p) => p.status === id).map(card)}</div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">{lista.map(card)}</div>
      )}
    </>
  );
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      {processoId ? (
        <div className="flex justify-end">
          <Button disabled={readOnly} onClick={() => setEditor({ prazo: null })}>
            <Plus className="h-4 w-4" />
            Novo prazo / tarefa
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Prazos e tarefas"
          subtitle="Vencimentos conferidos manualmente · America/Sao_Paulo"
          actions={
            <Button disabled={readOnly} onClick={() => setEditor({ prazo: null })}>
              <Plus className="h-4 w-4" />
              Novo prazo / tarefa
            </Button>
          }
        />
      )}
      <p className="rounded-md bg-muted p-3 text-sm">
        Lembretes aparecem dentro do aplicativo enquanto você o usa. Não há envio por e-mail ou
        WhatsApp. Use Adicionar à agenda para criar o compromisso no Google; o controle do prazo
        permanece independente.
      </p>
      {processoId ? (
        conteudo
      ) : (
        <Panel
          title={
            q.isError
              ? "Registros indisponíveis"
              : q.isPending
                ? "Registros"
                : `Registros (${lista.length})`
          }
        >
          {conteudo}
        </Panel>
      )}
      {editor && (
        <PrazoEditor
          prazo={editor.prazo}
          {...(processoId ? { processoId } : {})}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
