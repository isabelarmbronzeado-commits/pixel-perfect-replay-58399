import { ObservacoesEventoGoogle } from "./ObservacoesEventoGoogle";
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw, ExternalLink } from "lucide-react";
import { useGoogleAgenda } from "@/hooks/use-google-agenda";
import { useRelogioSP } from "@/hooks/use-prazos";
import { gradeMesAgenda, mudarMesAgenda, semanaAgenda } from "@/lib/agenda";
import { dataValida } from "@/lib/financeiro";
import { somarDias } from "@/lib/prazos";
import { eventoGoogleNoDia, type EventoGoogle } from "@/lib/google-calendar";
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
export function GoogleAgendaPanel() {
  const agora = useRelogioSP();
  const [dia, setDia] = useState(agora.dia);
  const [vista, setVista] = useState<Vista>("mes");
  const [busca, setBusca] = useState("");
  const [detalhe, setDetalhe] = useState<EventoGoogle | null>(null);
  const [obsAlterada, setObsAlterada] = useState(false);
  const [obsSalvando, setObsSalvando] = useState(false);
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
  const sucesso = resultado?.ok === true && !q.isError;
  const termo = normalizarBusca(busca);
  const eventos = sucesso
    ? resultado.eventos.filter(
        (e) =>
          !termo || normalizarBusca([e.titulo, e.descricao, e.local].join(" ")).includes(termo),
      )
    : [];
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
  function horario(e: EventoGoogle, d?: string) {
    return e.dia_inteiro
      ? "Dia inteiro"
      : d && e.inicio_data < d
        ? "Continua"
        : e.inicio_hora?.slice(0, 5);
  }
  function detalhes(e: EventoGoogle) {
    return (
      <div className="space-y-3 text-sm">
        <p>
          {formatarData(e.inicio_data)} · {horario(e)} — {formatarData(e.fim_data)}
          {!e.dia_inteiro ? ` · ${e.fim_hora?.slice(0, 5)}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          {e.status === "tentative" ? "A confirmar no Google" : "Confirmado no Google"} · Horários
          de São Paulo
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
        title="Agenda Jurídica"
        subtitle="Google Agenda do escritório · consulta de eventos"
        actions={
          <Button variant="outline" disabled={q.isFetching} onClick={() => q.refetch()}>
            <RefreshCw className={`h-4 w-4 ${q.isFetching ? "animate-spin" : ""}`} />
            {q.isFetching ? "Consultando…" : "Atualizar do Google"}
          </Button>
        }
      />
      <p className="rounded-md border border-border bg-muted p-3 text-sm">
        Aqui aparecem somente os eventos da Agenda Jurídica no Google. Para criar ou alterar
        eventos, use{" "}
        <a
          href="https://calendar.google.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-copper underline"
        >
          Google Agenda
        </a>
        . Os cadastros feitos na aba Agenda interna permanecem separados.
      </p>
      <Panel title="Calendário do Google">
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
            Consultando os eventos reais da Agenda Jurídica…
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
                                    <span className="ml-1 break-words">{e.titulo}</span>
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
                    : "A consulta ao Google foi concluída e não retornou eventos neste período."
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
              <DialogDescription>
                Evento da Agenda Jurídica · observações internas do escritório
              </DialogDescription>
            </DialogHeader>
            {detalhes(detalhe)}
            <ObservacoesEventoGoogle
              key={detalhe.id}
              eventoId={detalhe.id}
              onAlterada={setObsAlterada}
              onGravando={setObsSalvando}
            />
            <div className="flex justify-end">
              <Button variant="outline" disabled={obsSalvando} onClick={fecharDetalhe}>
                Fechar
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
