import { useAcesso } from "@/hooks/use-acesso";
import { podeEditarRegistro } from "@/lib/acesso-privado";
import { useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAgenda } from "@/hooks/use-agenda";
import { useVinculosGoogle } from "@/hooks/use-vinculos-google";
import { compromissoDoGoogle, pendentesNoPeriodo } from "@/lib/agenda-unificada";
import { formCompromisso, type Compromisso } from "@/lib/agenda";
import { salvarAgendaUnificada, enviarCompromissoGoogle } from "@/lib/agenda-unificada.functions";
import { CompromissoEditor } from "./CompromissoEditor";
import { ObservacoesEventoGoogle } from "./ObservacoesEventoGoogle";
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw, ExternalLink } from "lucide-react";
import { useGoogleAgenda } from "@/hooks/use-google-agenda";
import { useRelogioSP } from "@/hooks/use-prazos";
import { gradeMesAgenda, mudarMesAgenda, semanaAgenda } from "@/lib/agenda";
import { dataValida } from "@/lib/financeiro";
import { somarDias } from "@/lib/prazos";
import { eventoGoogleNoDia, ordenarEventosGoogle, type EventoGoogle } from "@/lib/google-calendar";
import { normalizarBusca } from "@/lib/processos";
import { formatarData } from "@/lib/documento";
import { Button, inputCls } from "@/components/hub/forms";
import { Empty, PageHeader, Panel } from "@/components/hub/kit";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
type Vista = "mes" | "semana" | "dia" | "lista";
type ItemAgenda = EventoGoogle & { interno?: Compromisso; pendente?: boolean; manual?: boolean };
export function GoogleAgendaPanel({
  processoId,
  readOnly = false,
  compromissoInicial,
  eventoInicial,
  diaInicial,
}: {
  processoId?: string;
  readOnly?: boolean;
  compromissoInicial?: string | undefined;
  eventoInicial?: string | undefined;
  diaInicial?: string | undefined;
}) {
  const acesso = useAcesso();
  const meu = (c: Compromisso) => podeEditarRegistro(c, acesso.data?.id);
  const podeEditarItem = (e: ItemAgenda) => (e.interno ? meu(e.interno) : !!acesso.data?.google);
  const qc = useQueryClient();
  const locais = useAgenda();
  const vinculos = useVinculosGoogle();
  const [editor, setEditor] = useState<{
    c: Compromisso | null;
    googleId?: string;
    etag?: string;
  } | null>(null);
  const inicial = useRef<string | null>(null);
  useEffect(() => {
    if (
      !compromissoInicial ||
      inicial.current === compromissoInicial ||
      !locais.data ||
      !vinculos.data
    )
      return;
    const c = locais.data.find((c) => c.id === compromissoInicial);
    if (c) {
      setDia(c.inicio_data);
      if (!vinculos.data.some((v) => v.compromisso_id === c.id) && meu(c)) setEditor({ c });
      else if (!meu(c))
        setDetalhe({
          id: `local-${c.id}`,
          titulo: c.titulo,
          descricao: c.descricao ?? "",
          local: c.local ?? "",
          inicio_data: c.inicio_data,
          inicio_hora: c.inicio_hora,
          fim_data: c.fim_data,
          fim_hora: c.fim_hora,
          dia_inteiro: c.dia_inteiro,
          status: "confirmed",
          link: null,
          reuniao: c.link,
          interno: c,
          manual: true,
        });
    }
    inicial.current = compromissoInicial;
  }, [compromissoInicial, locais.data, vinculos.data]);
  const invalidar = () => {
    qc.invalidateQueries({ queryKey: ["agenda"] });
    qc.invalidateQueries({ queryKey: ["agenda-vinculos"] });
    qc.invalidateQueries({ queryKey: ["google-agenda"] });
  };
  const publicar = useMutation({
    mutationFn: async (id: string) => {
      const r = await enviarCompromissoGoogle({ data: { id } });
      if (!r.ok) throw new Error(r.mensagem);
      return r;
    },
    onSuccess: (r) => {
      invalidar();
      toast.success(r.mensagem);
      setDetalhe(null);
    },
    onError: (e) => {
      invalidar();
      toast.error(e.message);
    },
  });
  const cancelar = useMutation({
    mutationFn: async (e: ItemAgenda) => {
      if (!podeEditarItem(e)) throw new Error("Compartilhado somente para consulta.");
      const c = e.interno ?? compromissoDoGoogle(e);
      const r = await salvarAgendaUnificada({
        data: {
          id: c.id,
          dados: { ...formCompromisso(c), status: "cancelado" },
          ...(!e.pendente && !e.manual ? { googleId: e.id } : {}),
          ...(e.etag ? { etag: e.etag } : {}),
        },
      });
      if (!r.ok) throw new Error(r.mensagem);
      return r;
    },
    onSuccess: (r) => {
      invalidar();
      toast.success(r.mensagem);
      setDetalhe(null);
    },
    onError: (e) => {
      invalidar();
      toast.error(e.message);
    },
  });
  const agora = useRelogioSP();
  const [dia, setDia] = useState(diaInicial && dataValida(diaInicial) ? diaInicial : agora.dia);
  const [vista, setVista] = useState<Vista>("mes");
  const [busca, setBusca] = useState("");
  const [detalhe, setDetalhe] = useState<ItemAgenda | null>(null);
  const [obsAlterada, setObsAlterada] = useState(false);
  const [obsSalvando, setObsSalvando] = useState(false);
  useEffect(() => {
    const compromissosVisiveis = locais.data;
    const usuario = acesso.data?.id;
    if (!compromissosVisiveis || !usuario) return;
    setDetalhe((atual) => {
      const interno = atual?.interno;
      if (!interno || podeEditarRegistro(interno, usuario)) return atual;
      return compromissosVisiveis.some((c) => c.id === interno.id && c.status !== "cancelado")
        ? atual
        : null;
    });
  }, [locais.data, acesso.data?.id]);
  function fecharDetalhe() {
    if (obsSalvando) return;
    if (
      obsAlterada &&
      !window.confirm("Descartar as alterações nas observações que ainda não foram salvas?")
    )
      return;
    setObsAlterada(false);
    setDetalhe(null);
  }
  const grade = gradeMesAgenda(dia),
    semana = semanaAgenda(dia);
  const inicio =
    vista === "mes"
      ? grade[0]!
      : vista === "semana"
        ? semana[0]!
        : vista === "dia"
          ? dia
          : `${dia.slice(0, 7)}-01`;
  const fim =
    vista === "mes"
      ? somarDias(grade[41]!, 1)
      : vista === "semana"
        ? somarDias(semana[6]!, 1)
        : vista === "dia"
          ? somarDias(dia, 1)
          : mudarMesAgenda(`${dia.slice(0, 7)}-01`, 1);
  const q = useGoogleAgenda({ inicio, fim });
  const resultado = q.data;
  const eventoAberto = useRef<string | null>(null);
  useEffect(() => {
    if (!q.data?.ok) return;
    const id =
      eventoInicial ??
      vinculos.data?.find((v) => v.compromisso_id === compromissoInicial)?.evento_id;
    if (!id || eventoAberto.current === id) return;
    const e = q.data.eventos.find((e) => e.id === id);
    if (e) {
      const vinculo = vinculos.data?.find((v) => v.evento_id === e.id);
      const c = locais.data?.find((c) => c.id === vinculo?.compromisso_id);
      setDetalhe({ ...e, ...(c ? { interno: compromissoDoGoogle(e, c) } : {}) });
      eventoAberto.current = id;
    }
  }, [q.data, eventoInicial, compromissoInicial, vinculos.data, locais.data]);

  const sucesso = resultado?.ok === true && !q.isError;
  const termo = normalizarBusca(busca);
  const diasPeriodo = Array.from({ length: 45 }, (_, i) => somarDias(inicio, i)).filter(
    (d) => d < fim,
  );
  const metadados = (e: EventoGoogle) => {
    const v = vinculos.data?.find((v) => v.evento_id === e.id);
    return locais.data?.find((c) => c.id === v?.compromisso_id);
  };
  const dadosLocaisDisponiveis =
    !!locais.data && !!vinculos.data && !locais.isError && !vinculos.isError;
  const recebidos: ItemAgenda[] = sucesso
    ? resultado.eventos.map((e) => {
        const c = metadados(e);
        return { ...e, ...(c ? { interno: compromissoDoGoogle(e, c) } : {}) };
      })
    : [];
  const pendentes = dadosLocaisDisponiveis
    ? pendentesNoPeriodo(locais.data ?? [], vinculos.data ?? [], recebidos, diasPeriodo)
    : [];
  const antigos = dadosLocaisDisponiveis
    ? (locais.data ?? []).filter(
        (c) =>
          acesso.data?.google &&
          meu(c) &&
          (c.status !== "cancelado" ||
            vinculos.data?.some(
              (v) => v.compromisso_id === c.id && ["pendente", "erro"].includes(v.estado),
            )) &&
          (!processoId || c.processo_id === processoId) &&
          !vinculos.data?.some(
            (v) => v.compromisso_id === c.id && ["sincronizado", "cancelado"].includes(v.estado),
          ),
      )
    : [];
  const semEnvio: ItemAgenda[] = pendentes.map((c) => ({
    id: `local-${c.id}`,
    titulo: c.titulo,
    descricao: c.descricao ?? "",
    local: c.local ?? "",
    inicio_data: c.inicio_data,
    inicio_hora: c.inicio_hora,
    fim_data: c.fim_data,
    fim_hora: c.fim_hora,
    dia_inteiro: c.dia_inteiro,
    status: "confirmed",
    link: null,
    reuniao: c.link,
    interno: c,
    pendente: !!acesso.data?.google && meu(c),
    manual: !acesso.data?.google || !meu(c),
  }));
  const eventos = [...recebidos, ...semEnvio]
    .sort(ordenarEventosGoogle)
    .filter(
      (e) =>
        (!processoId || e.interno?.processo_id === processoId) &&
        (!termo ||
          normalizarBusca(
            [
              e.titulo,
              e.descricao,
              e.local,
              e.interno?.clientes?.nome,
              e.interno?.processos?.numero,
            ].join(" "),
          ).includes(termo)),
    );
  const eventosDia = (d: string) => eventos.filter((e) => eventoGoogleNoDia(e, d));
  const titulo =
    vista === "mes" || vista === "lista"
      ? new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", {
          timeZone: "UTC",
          month: "long",
          year: "numeric",
        })
      : vista === "semana"
        ? `${formatarData(semana[0]!)} a ${formatarData(semana[6]!)}`
        : formatarData(dia);
  const navegar = (delta: number) =>
    setDia(
      vista === "mes" || vista === "lista"
        ? mudarMesAgenda(dia, delta)
        : somarDias(dia, delta * (vista === "semana" ? 7 : 1)),
    );
  const erro = q.isError
    ? "Não foi possível acessar a integração. Confira se sua sessão está ativa e tente atualizar."
    : resultado && !resultado.ok
      ? resultado.mensagem
      : null;
  function horario(e: ItemAgenda, d?: string) {
    return e.dia_inteiro
      ? "Dia inteiro"
      : d && e.inicio_data < d
        ? "Continua"
        : e.inicio_hora?.slice(0, 5);
  }
  function detalhes(e: ItemAgenda) {
    return (
      <div className="space-y-3 text-sm">
        {e.pendente && (
          <p className="rounded bg-yellow-100 p-2 text-xs text-yellow-950">
            {e.interno?.status === "cancelado"
              ? "Cancelamento pendente de confirmação no Google"
              : "Pendente de sincronização com o Google"}
          </p>
        )}
        {e.interno?.processos && (
          <p className="text-xs">
            Processo: {e.interno.processos.numero || e.interno.processos.titulo}
            {e.interno.clientes ? ` · Cliente: ${e.interno.clientes.nome}` : ""}
          </p>
        )}
        {e.recorrente && (
          <p className="text-xs">
            Evento recorrente: alterações e cancelamento afetam somente esta ocorrência.
          </p>
        )}
        {e.interno?.status === "realizado" && (
          <p className="text-xs text-green-700 dark:text-green-300">
            Realizado · controle do escritório
          </p>
        )}
        <p>
          {formatarData(e.inicio_data)} · {horario(e)} — {formatarData(e.fim_data)}
          {!e.dia_inteiro ? ` · ${e.fim_hora?.slice(0, 5)}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          {e.manual
            ? "Evento do hub · dados do último salvamento/sincronização"
            : e.pendente
              ? "Gravação ainda não confirmada no Google"
              : e.status === "tentative"
                ? "A confirmar no Google"
                : "Confirmado no Google"}{" "}
          · Horários de São Paulo
        </p>
        {e.local && (
          <p className="break-words">
            <strong>Local:</strong> {e.local}
          </p>
        )}
        {e.descricao && (
          <p className="whitespace-pre-wrap break-words text-muted-foreground">{e.descricao}</p>
        )}
        <div className="flex flex-wrap gap-3">
          {e.link && (
            <a
              href={e.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-copper underline"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir no Google Agenda
            </a>
          )}
          {e.reuniao && (
            <a
              href={e.reuniao}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-copper underline"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir reunião / audiência
            </a>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <PageHeader
        title={processoId ? "Compromissos do processo" : "Agenda"}
        subtitle={
          acesso.data?.google
            ? "Minha Agenda Jurídica · Hub e Google"
            : "Minha agenda · compromissos pessoais e compartilhados"
        }
        actions={
          <>
            <Button disabled={readOnly || !acesso.data} onClick={() => setEditor({ c: null })}>
              Novo compromisso
            </Button>
            <Button
              variant="outline"
              disabled={q.isFetching}
              onClick={() => {
                invalidar();
                q.refetch();
              }}
            >
              <RefreshCw className={`h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} />
              {q.isFetching ? "Atualizando…" : "Atualizar agenda"}
            </Button>
          </>
        }
      />
      <p className="rounded-md border border-border bg-muted p-3 text-sm">
        {acesso.data?.google
          ? "Seus novos compromissos também são gravados no Google. Os colegas selecionados consultam os eventos compartilhados na agenda do Hub."
          : "Veja seus compromissos e os que foram compartilhados com você."}
      </p>
      {(locais.isError || vinculos.isError) && (
        <div role="alert" className="rounded-md border border-destructive/30 p-3 text-sm">
          Não foi possível consultar todos os vínculos do hub. Confira se 0011_agenda_unificada.sql
          foi instalado. O Google continua sendo consultado; os registros locais não puderam ser
          conferidos.
        </div>
      )}
      {(locais.isPending || vinculos.isPending) && (
        <p role="status" className="text-xs">
          Conferindo vínculos e registros anteriores…
        </p>
      )}
      {!!antigos.length && (
        <details className="rounded-md border border-yellow-400 bg-yellow-50 p-3 text-sm text-yellow-950 dark:bg-yellow-950/30 dark:text-yellow-100">
          <summary className="cursor-pointer font-medium">
            Registros anteriores ou com envio pendente ({antigos.length})
          </summary>
          <p className="my-2 text-xs">
            Confira cada registro antes de enviar. Título, datas, local, descrição e link serão
            gravados no Google. Se ele já foi criado manualmente no Google, confira antes para
            evitar uma cópia.
          </p>
          <ul className="divide-y divide-yellow-300">
            {antigos.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {formatarData(c.inicio_data)} · {c.titulo}
                </span>
                {c.status === "cancelado" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs">Exclusão não confirmada no Google</span>
                    <Button
                      variant="danger"
                      disabled={publicar.isPending || cancelar.isPending}
                      onClick={() => publicar.mutate(c.id)}
                    >
                      {publicar.isPending ? "Excluindo…" : "Concluir exclusão"}
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={publicar.isPending || cancelar.isPending}
                      onClick={() => setEditor({ c })}
                    >
                      Conferir / editar
                    </Button>
                    <Button
                      disabled={publicar.isPending || cancelar.isPending}
                      onClick={() => publicar.mutate(c.id)}
                    >
                      {publicar.isPending ? "Enviando…" : "Enviar ao Google"}
                    </Button>
                    <Button
                      variant="danger"
                      disabled={publicar.isPending || cancelar.isPending}
                      onClick={() =>
                        window.confirm(
                          `Excluir “${c.titulo}” do Hub? Se ele já estiver no Google Agenda, também sai de lá.`,
                        ) &&
                        cancelar.mutate({
                          id: `local-${c.id}`,
                          titulo: c.titulo,
                          descricao: c.descricao ?? "",
                          local: c.local ?? "",
                          inicio_data: c.inicio_data,
                          inicio_hora: c.inicio_hora,
                          fim_data: c.fim_data,
                          fim_hora: c.fim_hora,
                          dia_inteiro: c.dia_inteiro,
                          status: "confirmed",
                          link: null,
                          reuniao: c.link,
                          interno: c,
                          pendente: true,
                        })
                      }
                    >
                      Excluir
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {acesso.isError && (
        <p role="alert">Não foi possível conferir seu acesso. Atualize a página.</p>
      )}
      <Panel title="Meu calendário">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap gap-1"
            role="group"
            aria-label="Visualização do Google Agenda"
          >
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
            <Button
              variant="outline"
              aria-label="Período anterior do Google Agenda"
              onClick={() => navegar(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" onClick={() => setDia(agora.dia)}>
              Hoje
            </Button>
            <Button
              variant="outline"
              aria-label="Próximo período do Google Agenda"
              onClick={() => navegar(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <input
              aria-label="Data do Google Agenda"
              type="date"
              className={`${inputCls} w-auto`}
              value={dia}
              onChange={(e) => dataValida(e.target.value) && setDia(e.target.value)}
            />
          </div>
        </div>
        <input
          className={`${inputCls} mb-4 max-w-md`}
          aria-label="Buscar eventos do Google"
          placeholder="Buscar título, descrição ou local neste período…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <h2 className="mb-3 text-xl font-semibold capitalize text-primary">{titulo}</h2>
        {q.isPending || q.isFetching ? (
          <p role="status" className="py-6 text-sm">
            Carregando sua agenda…
          </p>
        ) : erro ? (
          <div
            role="alert"
            className="space-y-3 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm"
          >
            <p>{erro}</p>
            {resultado && !resultado.ok && (
              <p className="text-xs font-medium">Referência para suporte: {resultado.codigo}</p>
            )}
            <p className="text-xs">
              A consulta não foi concluída. Isso não significa que sua agenda esteja livre.
            </p>
            {resultado && !resultado.ok && resultado.codigo === "CONFIGURACAO_PENDENTE" && (
              <p className="text-xs">
                A configuração deve existir no servidor do Lovable. Não coloque chaves no código do
                GitHub nem as envie pelo chat.
              </p>
            )}
            <Button variant="outline" onClick={() => q.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : sucesso ? (
          <>
            <p className="mb-3 text-xs text-muted-foreground">
              Consulta concluída ·{" "}
              {new Date(resultado.consultadoEm).toLocaleString("pt-BR", {
                timeZone: "America/Sao_Paulo",
              })}{" "}
              · {eventos.length} evento(s) nesta seleção
            </p>
            {vista === "mes" ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] table-fixed border-collapse text-sm">
                  <caption className="sr-only">Agenda Jurídica · {titulo}</caption>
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
                    {Array.from({ length: 6 }, (_, i) => (
                      <tr key={i}>
                        {grade.slice(i * 7, i * 7 + 7).map((d) => {
                          const lista = eventosDia(d);
                          return (
                            <td
                              key={d}
                              className={`h-28 border border-border p-1.5 align-top ${d.slice(0, 7) !== dia.slice(0, 7) ? "bg-muted/40" : ""}`}
                            >
                              <button
                                className={`mb-1 rounded px-2 py-1 text-xs ${d === agora.dia ? "bg-copper text-copper-foreground" : "hover:bg-muted"}`}
                                aria-label={`Eventos Google em ${formatarData(d)}`}
                                onClick={() => {
                                  setDia(d);
                                  setVista("dia");
                                }}
                              >
                                {Number(d.slice(8))}
                              </button>
                              <div className="space-y-1">
                                {lista.slice(0, 3).map((e) => (
                                  <button
                                    key={e.id}
                                    className="block w-full rounded border border-border bg-muted/60 p-1 text-left text-xs hover:bg-accent"
                                    onClick={() => setDetalhe(e)}
                                  >
                                    <strong>{horario(e, d)}</strong>
                                    <span className="ml-1 break-words">
                                      {e.titulo}
                                      {e.pendente ? " · pendente" : ""}
                                    </span>
                                  </button>
                                ))}
                                {lista.length > 3 && (
                                  <button
                                    className="text-xs text-copper underline"
                                    onClick={() => {
                                      setDia(d);
                                      setVista("dia");
                                    }}
                                  >
                                    +{lista.length - 3} evento(s)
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
                {semana.map((d) => (
                  <section key={d} className="space-y-2 rounded-md border border-border p-3">
                    <h3 className="font-semibold text-primary">{formatarData(d)}</h3>
                    {eventosDia(d).length ? (
                      eventosDia(d).map((e) => (
                        <button
                          key={e.id}
                          className="block w-full rounded-md bg-muted p-2 text-left text-sm"
                          onClick={() => setDetalhe(e)}
                        >
                          <strong className="block text-xs text-copper">{horario(e, d)}</strong>
                          {e.titulo}
                          {e.pendente ? " · pendente" : ""}
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-muted-foreground">Nenhum evento nesta seleção.</p>
                    )}
                  </section>
                ))}
              </div>
            ) : eventos.length ? (
              <ul className="grid gap-3 xl:grid-cols-2">
                {eventos.map((e) => (
                  <li key={e.id} className="min-w-0 space-y-3 rounded-md border border-border p-4">
                    <h3 className="break-words text-lg font-semibold text-primary">{e.titulo}</h3>
                    {detalhes(e)}
                    <Button variant="outline" onClick={() => setDetalhe(e)}>
                      Observações / detalhes
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                icon={CalendarDays}
                title="Nenhum evento nesta seleção"
                text={
                  busca
                    ? "A consulta foi concluída. Altere a busca ou o período."
                    : "Nenhum evento visível neste período."
                }
              />
            )}
          </>
        ) : null}
      </Panel>
      {detalhe && (
        <Dialog open onOpenChange={(o) => !o && fecharDetalhe()}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle className="break-words">{detalhe.titulo}</DialogTitle>
              <DialogDescription>Compromisso do escritório · Agenda Jurídica</DialogDescription>
            </DialogHeader>
            {detalhes(detalhe)}
            {!podeEditarItem(detalhe) && (
              <p className="rounded bg-muted p-3 text-sm">
                Compartilhado para consulta. Alterações são feitas pelo proprietário.
              </p>
            )}
            {!detalhe.pendente && !detalhe.manual && acesso.data?.google && (
              <ObservacoesEventoGoogle
                key={detalhe.id}
                eventoId={detalhe.id}
                onAlterada={setObsAlterada}
                onGravando={setObsSalvando}
              />
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={
                  !podeEditarItem(detalhe) ||
                  obsAlterada ||
                  obsSalvando ||
                  cancelar.isPending ||
                  !dadosLocaisDisponiveis
                }
                onClick={() => {
                  const e = detalhe;
                  setDetalhe(null);
                  setEditor({
                    c: e.interno ?? compromissoDoGoogle(e),
                    ...(!e.pendente && !e.manual ? { googleId: e.id } : {}),
                    ...(e.etag ? { etag: e.etag } : {}),
                  });
                }}
              >
                Editar compromisso
              </Button>
              {detalhe.pendente &&
                detalhe.interno &&
                podeEditarItem(detalhe) &&
                acesso.data?.google && (
                  <Button
                    disabled={publicar.isPending || obsSalvando}
                    onClick={() => publicar.mutate(detalhe.interno!.id)}
                  >
                    Enviar ao Google
                  </Button>
                )}
              <Button
                variant="danger"
                disabled={
                  !podeEditarItem(detalhe) ||
                  obsAlterada ||
                  obsSalvando ||
                  cancelar.isPending ||
                  !dadosLocaisDisponiveis
                }
                onClick={() =>
                  window.confirm(
                    detalhe.manual
                      ? "Excluir este compromisso da sua agenda?"
                      : "Excluir este compromisso do Hub e do Google Agenda? Em eventos recorrentes, somente esta ocorrência será excluída.",
                  ) && cancelar.mutate(detalhe)
                }
              >
                {cancelar.isPending ? "Excluindo…" : "Excluir compromisso"}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button variant="outline" disabled={obsSalvando} onClick={fecharDetalhe}>
                Fechar
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {editor && (
        <CompromissoEditor
          compromisso={editor.c}
          {...(editor.googleId ? { googleId: editor.googleId } : {})}
          {...(editor.etag ? { etag: editor.etag } : {})}
          {...(processoId ? { processoId } : {})}
          dia={dia}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
