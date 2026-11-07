import { podeEditarRegistro } from "@/lib/acesso-privado";
import { lazy, Suspense, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, Download, Pencil, Plus, Wallet } from "lucide-react";
import { useFinanceiro } from "@/hooks/use-financeiro";
import { useProfile } from "@/hooks/use-profile";
import { useRelogioSP } from "@/hooks/use-prazos";
import {
  parcelasDe,
  recebidoParcela,
  saldoAberto,
  saldoBruto,
  resumoFinanceiro,
  periodoValido,
  statusParcela,
  moeda,
  valorInput,
  erroFinanceiro,
  baixarCSV,
  dentro,
  TIPO_HONORARIO,
  type Lancamento,
} from "@/lib/financeiro";
import { normalizarBusca } from "@/lib/processos";
import { formatarData } from "@/lib/documento";
import { Button, Field, inputCls } from "@/components/hub/forms";
import { Empty, PageHeader, Panel, Stat } from "@/components/hub/kit";
import { LancamentoEditor } from "./LancamentoEditor";
import { FinanceiroAcoes, type AcaoFinanceira } from "./FinanceiroAcoes";
const FinanceiroGraficos = lazy(() => import("./FinanceiroGraficos"));
export function FinanceiroWorkspace({
  processoId,
  readOnly = false,
}: {
  processoId?: string;
  readOnly?: boolean;
}) {
  const perfil = useProfile();
  const q = useFinanceiro();
  const agora = useRelogioSP();
  const [inicio, setInicio] = useState(`${agora.dia.slice(0, 7)}-01`);
  const [fim, setFim] = useState(agora.dia);
  const [area, setArea] = useState("");
  const [cliente, setCliente] = useState("");
  const [processo, setProcesso] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [aba, setAba] = useState("parcelas");
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("abertos");
  const [origem, setOrigem] = useState("");
  const [vencDe, setVencDe] = useState("");
  const [vencAte, setVencAte] = useState("");
  const [editor, setEditor] = useState<{ lancamento?: Lancamento } | null>(null);
  const [acao, setAcao] = useState<AcaoFinanceira | null>(null);
  if (perfil.isPending) return <p role="status">Carregando permissões…</p>;
  if (perfil.isError)
    return <p role="alert">Não foi possível verificar suas permissões. Atualize a página.</p>;
  if (!perfil.data?.profile?.id)
    return (
      <p className="rounded-md bg-muted p-4 text-sm">
        Entre no sistema com uma conta ativa para acessar o financeiro.
      </p>
    );
  const todos = (q.data ?? []).filter((l) => !processoId || l.processo_id === processoId);
  const nomeArea = (l: Lancamento) => l.processos?.area?.trim() || "Sem área vinculada";
  const areas = [...new Set(todos.map(nomeArea))].sort();
  const clientes = new Map(
    todos
      .filter((l) => l.cliente_id)
      .map((l) => [l.cliente_id!, l.clientes?.nome || "Cliente sem nome"]),
  );
  const processos = new Map(
    todos
      .filter((l) => l.processo_id)
      .map((l) => [
        l.processo_id!,
        l.processos?.numero || l.processos?.titulo || "Processo sem título",
      ]),
  );
  const pessoas = new Map(
    todos
      .filter((l) => l.responsavel_id)
      .map((l) => [
        l.responsavel_id!,
        l.profiles?.nome_completo || l.profiles?.email || "Responsável sem nome",
      ]),
  );
  const filtrados = todos.filter(
    (l) =>
      (!area || nomeArea(l) === area) &&
      (!cliente || l.cliente_id === cliente) &&
      (!processo || l.processo_id === processo) &&
      (!responsavel || l.responsavel_id === responsavel),
  );
  const periodo = { inicio, fim };
  const periodoOK = periodoValido(periodo);
  const resumo = resumoFinanceiro(filtrados, periodo, agora.dia);
  const termo = normalizarBusca(busca);
  const lancamentos = filtrados.filter(
    (l) =>
      (!termo ||
        normalizarBusca(
          [l.descricao, l.clientes?.nome, l.processos?.titulo, l.processos?.numero].join(" "),
        ).includes(termo)) &&
      (!origem || l.origem === origem),
  );
  const parcelas = parcelasDe(lancamentos)
    .filter(
      (p) =>
        (!vencDe || p.vencimento >= vencDe) &&
        (!vencAte || p.vencimento <= vencAte) &&
        (!status ||
          (status === "abertos"
            ? saldoAberto(p) > 0
            : status === "quitados"
              ? !p.cancelado_em && saldoBruto(p) === 0
              : status === "cancelados"
                ? !!p.cancelado_em
                : saldoAberto(p) > 0 && p.vencimento < agora.dia)),
    )
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.numero - b.numero);
  const movimentos = parcelasDe(lancamentos)
    .flatMap((p) =>
      p.fin_movimentos.filter((m) => dentro(m.data_efetiva, periodo)).map((m) => ({ p, m })),
    )
    .sort((a, b) => b.m.data_efetiva.localeCompare(a.m.data_efetiva));
  function exportar() {
    if (aba === "movimentos")
      baixarCSV("movimentos-financeiros.csv", [
        [
          "Lançamento",
          "Origem",
          "Natureza",
          "Cliente",
          "Área",
          "Parcela",
          "Data efetiva",
          "Valor R$",
          "Status",
          "Justificativa de estorno",
        ],
        ...movimentos.map(({ p, m }) => [
          p.lancamento.descricao,
          p.lancamento.origem,
          p.lancamento.natureza,
          p.lancamento.clientes?.nome,
          nomeArea(p.lancamento),
          p.numero,
          m.data_efetiva,
          valorInput(m.valor_centavos),
          m.estornado_em ? "Estornado" : "Efetivo",
          m.motivo_estorno,
        ]),
      ]);
    else
      baixarCSV("parcelas-financeiras.csv", [
        [
          "Lançamento",
          "Origem",
          "Natureza",
          "Cliente",
          "Área",
          "Processo",
          "Parcela",
          "Vencimento",
          "Valor previsto R$",
          "Efetivo R$",
          "Saldo em aberto R$",
          "Status",
        ],
        ...(aba === "lancamentos" ? parcelasDe(lancamentos) : parcelas).map((p) => [
          p.lancamento.descricao,
          p.lancamento.origem,
          p.lancamento.natureza,
          p.lancamento.clientes?.nome,
          nomeArea(p.lancamento),
          p.lancamento.processos?.numero || p.lancamento.processos?.titulo,
          p.numero,
          p.vencimento,
          valorInput(p.valor_centavos),
          valorInput(recebidoParcela(p)),
          valorInput(saldoAberto(p)),
          statusParcela(p, agora.dia),
        ]),
      ]);
  }
  const novo = (
    <Button disabled={readOnly} onClick={() => setEditor({})}>
      <Plus className="h-4 w-4" />
      Novo lançamento
    </Button>
  );
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {processoId ? (
        <div className="flex justify-end">{novo}</div>
      ) : (
        <PageHeader
          title="Financeiro"
          subtitle="Honorários, despesas e valores de terceiros · registros manuais em reais"
          actions={novo}
        />
      )}
      {q.isPending ? (
        <p role="status">Carregando financeiro…</p>
      ) : q.isError ? (
        <div
          role="alert"
          className="space-y-2 rounded-md bg-destructive/10 p-4 text-sm text-destructive"
        >
          <p>{erroFinanceiro(q.error)} Os totais não podem ser consultados agora.</p>
          <Button variant="outline" onClick={() => q.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : (
        <>
          <Panel title="Filtros gerais — também valem para os gráficos">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Área do Direito">
                <select
                  aria-label="Filtrar financeiro por área"
                  className={inputCls}
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                >
                  <option value="">Todas as áreas</option>
                  {areas.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </Field>
              <Field label="Cliente">
                <select
                  className={inputCls}
                  value={cliente}
                  onChange={(e) => setCliente(e.target.value)}
                >
                  <option value="">Todos</option>
                  {[...clientes].map(([id, nome]) => (
                    <option key={id} value={id}>
                      {nome}
                    </option>
                  ))}
                </select>
              </Field>
              {!processoId && (
                <Field label="Processo">
                  <select
                    className={inputCls}
                    value={processo}
                    onChange={(e) => setProcesso(e.target.value)}
                  >
                    <option value="">Todos</option>
                    {[...processos].map(([id, nome]) => (
                      <option key={id} value={id}>
                        {nome}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Responsável">
                <select
                  className={inputCls}
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                >
                  <option value="">Todos</option>
                  {[...pessoas].map(([id, nome]) => (
                    <option key={id} value={id}>
                      {nome}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="mt-3">
              <Button
                variant="outline"
                onClick={() => {
                  setArea("");
                  setCliente("");
                  setProcesso("");
                  setResponsavel("");
                }}
              >
                Limpar filtros gerais
              </Button>
            </div>
          </Panel>
          <Panel title="Período de caixa — data efetiva dos pagamentos">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Caixa de">
                <input
                  type="date"
                  className={inputCls}
                  value={inicio}
                  onChange={(e) => setInicio(e.target.value)}
                />
              </Field>
              <Field label="Caixa até">
                <input
                  type="date"
                  className={inputCls}
                  value={fim}
                  onChange={(e) => setFim(e.target.value)}
                />
              </Field>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Este período afeta recebido, despesas e caixa mensal. Saldos a receber/a pagar e
              gráficos de honorários incluem todos os vencimentos dos filtros gerais. Use um
              intervalo de até 24 meses.
            </p>
            {!periodoOK && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                Informe datas válidas, em ordem e em um intervalo de até 24 meses.
              </p>
            )}
          </Panel>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Stat
              label="Recebido no período"
              value={periodoOK ? moeda(resumo.recebido) : "—"}
              hint="Honorários efetivamente recebidos"
              icon={ArrowDownLeft}
              tone="copper"
            />
            <Stat
              label="Despesas pagas no período"
              value={periodoOK ? moeda(resumo.despesas) : "—"}
              hint="Saídas efetivas do escritório"
              icon={ArrowUpRight}
            />
            <Stat
              label="Resultado de caixa do período"
              value={periodoOK ? moeda(resumo.resultado) : "—"}
              hint="Recebimentos menos despesas pagas"
              icon={Wallet}
            />
            <Stat
              label="Honorários a receber"
              value={moeda(resumo.aReceber)}
              hint="Saldo aberto de todos os vencimentos"
              icon={Wallet}
              tone="copper"
            />
            <Stat
              label="Despesas a pagar"
              value={moeda(resumo.aPagar)}
              hint="Saldo aberto de todos os vencimentos"
              icon={ArrowUpRight}
            />
            <Stat
              label="Honorários vencidos"
              value={moeda(resumo.vencido)}
              hint="Saldo aberto com vencimento anterior a hoje"
              icon={Wallet}
              tone="danger"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Saldos cancelados de honorários: {moeda(resumo.cancelado)}. Valores já recebidos
            permanecem no caixa; estornos corrigem os totais na data efetiva original.
          </p>
          {!processoId && periodoOK && (
            <Suspense fallback={<p role="status">Carregando gráficos…</p>}>
              <FinanceiroGraficos lancamentos={filtrados} periodo={periodo} hoje={agora.dia} />
            </Suspense>
          )}
          <Panel title="Valores de clientes sob guarda — separados da receita">
            <div className="grid gap-3 text-sm sm:grid-cols-3">
              <p>
                Entradas efetivas: <strong>{moeda(resumo.terceirosEntradas)}</strong>
              </p>
              <p>
                Repasses efetivos: <strong>{moeda(resumo.terceirosSaidas)}</strong>
              </p>
              <p className={resumo.terceirosSaldo < 0 ? "text-destructive" : ""}>
                Saldo registrado sob guarda: <strong>{moeda(resumo.terceirosSaldo)}</strong>
              </p>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Todos os períodos dos filtros gerais. Entradas e repasses de terceiros não compõem a
              receita, as despesas ou o resultado do escritório.
            </p>
            {resumo.terceirosSaldo < 0 && (
              <p className="mt-2 text-sm text-destructive">
                Os repasses registrados superam as entradas de terceiros. Confira se faltam
                registros.
              </p>
            )}
          </Panel>
          <Panel
            title="Registros financeiros"
            action={
              <Button
                variant="outline"
                onClick={exportar}
                disabled={aba === "movimentos" && !periodoOK}
              >
                <Download className="h-4 w-4" />
                {aba === "movimentos" ? "CSV de movimentos" : "CSV de parcelas"}
              </Button>
            }
          >
            <div
              role="group"
              aria-label="Visualização financeira"
              className="mb-4 flex flex-wrap gap-2"
            >
              {[
                ["parcelas", "Parcelas"],
                ["lancamentos", "Lançamentos"],
                ["movimentos", "Pagamentos / estornos"],
              ].map(([id, label]) => (
                <Button
                  key={id}
                  variant={aba === id ? "primary" : "outline"}
                  aria-pressed={aba === id}
                  onClick={() => setAba(id!)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                aria-label="Buscar lançamento financeiro"
                placeholder="Descrição, cliente ou processo…"
                className={inputCls}
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
              <select
                aria-label="Origem dos registros"
                className={inputCls}
                value={origem}
                onChange={(e) => setOrigem(e.target.value)}
              >
                <option value="">Todas as origens</option>
                <option value="honorarios">Honorários</option>
                <option value="despesa">Despesas</option>
                <option value="terceiros">Valores de terceiros</option>
              </select>
              {aba === "parcelas" && (
                <>
                  <select
                    aria-label="Situação das parcelas"
                    className={inputCls}
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="abertos">Saldos em aberto</option>
                    <option value="">Todas as situações</option>
                    <option value="quitados">Quitados</option>
                    <option value="vencidos">Vencidos</option>
                    <option value="cancelados">Cancelados</option>
                  </select>
                  <Field label="Vencimento de">
                    <input
                      type="date"
                      className={inputCls}
                      value={vencDe}
                      onChange={(e) => setVencDe(e.target.value)}
                    />
                  </Field>
                  <Field label="Vencimento até">
                    <input
                      type="date"
                      className={inputCls}
                      value={vencAte}
                      onChange={(e) => setVencAte(e.target.value)}
                    />
                  </Field>
                </>
              )}
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              Os filtros desta lista não alteram os gráficos ou indicadores. Pagamentos/estornos
              usam o período de caixa; parcelas usam seus filtros de vencimento.
            </p>
            {aba === "parcelas" ? (
              !parcelas.length ? (
                <Empty
                  icon={Wallet}
                  title="Nenhuma parcela nesta seleção"
                  text="Cadastre um lançamento ou altere os filtros para consultar parcelas quitadas e canceladas."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left">
                        {[
                          "Lançamento / cliente",
                          "Área / processo",
                          "Parcela / vencimento",
                          "Previsto",
                          "Efetivo",
                          "Saldo",
                          "Situação / ações",
                        ].map((t) => (
                          <th key={t} scope="col" className="p-2">
                            {t}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parcelas.map((p) => (
                        <tr key={p.id} className="border-b border-border align-top last:border-0">
                          <td className="p-2">
                            <p className="font-medium">{p.lancamento.descricao}</p>
                            <p className="text-xs text-muted-foreground">
                              {p.lancamento.clientes?.nome || "Sem cliente"} ·{" "}
                              {p.lancamento.natureza === "receber" ? "A receber" : "A pagar"}
                              {p.lancamento.origem === "terceiros" ? " · Terceiros" : ""}
                            </p>
                          </td>
                          <td className="p-2">
                            <p>{nomeArea(p.lancamento)}</p>
                            {p.lancamento.processos && (
                              <Link
                                className="text-xs text-copper underline"
                                to={p.lancamento.processos.arquivado ? "/arquivados" : "/processos"}
                                search={{ processo: p.lancamento.processos.id }}
                              >
                                {p.lancamento.processos.numero || p.lancamento.processos.titulo}
                              </Link>
                            )}
                          </td>
                          <td className="p-2">
                            {p.numero}/{p.lancamento.numero_parcelas}
                            <p>{formatarData(p.vencimento)}</p>
                          </td>
                          <td className="whitespace-nowrap p-2">{moeda(p.valor_centavos)}</td>
                          <td className="whitespace-nowrap p-2">{moeda(recebidoParcela(p))}</td>
                          <td className="whitespace-nowrap p-2">{moeda(saldoAberto(p))}</td>
                          <td className="space-y-2 p-2">
                            <p
                              className={
                                saldoAberto(p) > 0 && p.vencimento < agora.dia
                                  ? "font-medium text-destructive"
                                  : ""
                              }
                            >
                              {statusParcela(p, agora.dia)}
                            </p>
                            {p.motivo_cancelamento && (
                              <p className="text-xs text-muted-foreground">
                                {p.motivo_cancelamento}
                              </p>
                            )}
                            <div className="flex flex-wrap gap-1">
                              <Button
                                variant="outline"
                                disabled={
                                  !podeEditarRegistro(p.lancamento, perfil.data?.profile?.id)
                                }
                                onClick={() => setEditor({ lancamento: p.lancamento })}
                              >
                                Editar
                              </Button>
                              {saldoAberto(p) > 0 && (
                                <>
                                  <Button
                                    disabled={
                                      !podeEditarRegistro(p.lancamento, perfil.data?.profile?.id)
                                    }
                                    onClick={() => setAcao({ tipo: "registrar", parcela: p })}
                                  >
                                    {p.lancamento.natureza === "receber" ? "Receber" : "Pagar"}
                                  </Button>
                                  <Button
                                    variant="danger"
                                    disabled={
                                      !podeEditarRegistro(p.lancamento, perfil.data?.profile?.id)
                                    }
                                    onClick={() => setAcao({ tipo: "cancelar", parcela: p })}
                                  >
                                    Cancelar saldo
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : aba === "lancamentos" ? (
              !lancamentos.length ? (
                <Empty
                  icon={Wallet}
                  title="Nenhum lançamento"
                  text="Cadastre honorários, despesas ou valores de terceiros."
                />
              ) : (
                <ul className="divide-y divide-border">
                  {lancamentos.map((l) => (
                    <li
                      key={l.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-4"
                    >
                      <div>
                        <h3 className="text-lg font-semibold text-primary">{l.descricao}</h3>
                        <p className="text-sm">
                          {l.clientes?.nome || "Sem cliente"} · {nomeArea(l)} ·{" "}
                          {l.tipo_honorario
                            ? TIPO_HONORARIO[l.tipo_honorario]
                            : l.origem === "despesa"
                              ? "Despesa"
                              : "Terceiros"}
                        </p>
                        <p className="text-sm">
                          Valor do lançamento: {moeda(l.valor_centavos)} · {l.numero_parcelas}{" "}
                          parcela(s) · {formatarData(l.data_lancamento)}
                        </p>
                        {l.observacoes && (
                          <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                            {l.observacoes}
                          </p>
                        )}
                      </div>
                      <Button
                        variant="outline"
                        disabled={!podeEditarRegistro(l, perfil.data?.profile?.id)}
                        onClick={() => setEditor({ lancamento: l })}
                      >
                        <Pencil className="h-4 w-4" />
                        Editar lançamento
                      </Button>
                    </li>
                  ))}
                </ul>
              )
            ) : !periodoOK ? (
              <p role="alert">Corrija o período de caixa para consultar os pagamentos.</p>
            ) : !movimentos.length ? (
              <Empty
                icon={Wallet}
                title="Nenhum pagamento neste período"
                text="Recebimentos e pagamentos efetivos aparecerão aqui com seu histórico de estornos."
              />
            ) : (
              <ul className="divide-y divide-border">
                {movimentos.map(({ p, m }) => (
                  <li key={m.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">
                        {p.lancamento.descricao} · Parcela {p.numero}/{p.lancamento.numero_parcelas}
                      </p>
                      <p className="text-sm">
                        {formatarData(m.data_efetiva)} · {moeda(m.valor_centavos)} ·{" "}
                        {p.lancamento.natureza === "receber" ? "Entrada" : "Saída"} ·{" "}
                        {m.estornado_em ? "Estornado" : "Efetivo"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {p.lancamento.clientes?.nome} · {nomeArea(p.lancamento)}
                        {m.observacoes ? ` · ${m.observacoes}` : ""}
                      </p>
                      {m.estornado_em && (
                        <p className="text-xs text-muted-foreground">
                          Estornado em{" "}
                          {new Date(m.estornado_em).toLocaleString("pt-BR", {
                            timeZone: "America/Sao_Paulo",
                          })}
                          : {m.motivo_estorno}
                        </p>
                      )}
                    </div>
                    {!m.estornado_em && (
                      <Button
                        variant="danger"
                        disabled={!podeEditarRegistro(p.lancamento, perfil.data?.profile?.id)}
                        onClick={() => setAcao({ tipo: "estornar", parcela: p, movimento: m })}
                      >
                        Estornar registro
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
      {editor && (
        <LancamentoEditor
          key={editor.lancamento?.id ?? "novo"}
          {...editor}
          {...(processoId ? { processoId } : {})}
          onClose={() => setEditor(null)}
        />
      )}
      {acao && <FinanceiroAcoes acao={acao} onClose={() => setAcao(null)} />}
    </div>
  );
}
