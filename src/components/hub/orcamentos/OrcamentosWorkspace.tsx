import { useState, type FormEvent, type ReactNode } from "react";
import { Calculator, ExternalLink, Copy, Scale, Clock3, FileDown } from "lucide-react";
import type { DadosPdf, DestinoPdfContratual, IdentificacaoPdf } from "@/lib/orcamento-pdf";
import { SeletorArea, SeletorServico } from "./SeletorServico";
import { toast } from "sonner";
import { Button, Field, inputCls } from "@/components/hub/forms";
import { PageHeader, Panel } from "@/components/hub/kit";
import { moeda, valorInput } from "@/lib/financeiro";
import { normalizarBusca } from "@/lib/processos";
import {
  SERVICOS_OAB,
  FONTE_OAB,
  FONTE_IPCA,
  FONTE_CPC,
  atualizarPiso,
  calcularOrcamento,
  precisaBaseEconomica,
  usaPercentualContratual,
  calcularSucumbencia,
  type AnoTabela,
  type EntradaOrcamento,
  type Orcamento,
} from "@/lib/orcamentos";
const areas = [...new Set(SERVICOS_OAB.map((s) => s.area))];
const vazio = (): EntradaOrcamento => ({
  servicoId: "",
  ano: "2026",
  horas: "1",
  valorHora: valorInput(atualizarPiso(53085, "2026")),
  complexidade: "1",
  base: "",
  percentual: "",
  pisoManual: "",
  conferido: false,
  quotaLitis: false,
});
function Aviso({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border border-yellow-400/70 bg-yellow-50 p-3 text-sm text-yellow-950 dark:bg-yellow-950/30 dark:text-yellow-100">
      {children}
    </div>
  );
}
function Valor({ value }: { value: number }) {
  return <span className="break-words tabular-nums [overflow-wrap:anywhere]">{moeda(value)}</span>;
}
export function OrcamentosWorkspace() {
  const [aba, setAba] = useState<"contratuais" | "sucumbenciais">("contratuais");
  const [v, setV] = useState(vazio);
  const [incluirPercentual, setIncluirPercentual] = useState(false);
  const [area, setArea] = useState("");
  const [busca, setBusca] = useState("");
  const [resultado, setResultado] = useState<Orcamento | null>(null);
  const [erro, setErro] = useState("");
  const [baseSuc, setBaseSuc] = useState("");
  const [tipoBase, setTipoBase] = useState("Valor da causa");
  const [pctSuc, setPctSuc] = useState("10");
  const [suc, setSuc] = useState<number | null>(null);
  const [erroSuc, setErroSuc] = useState("");
  const [identificacao, setIdentificacao] = useState<IdentificacaoPdf>({
    cliente: "",
    profissional: "",
    oab: "",
  });
  const [exportando, setExportando] = useState(false);
  const selecionado = SERVICOS_OAB.find((s) => s.id === v.servicoId);
  const usaBase = precisaBaseEconomica(v);
  const usaPercentual = usaPercentualContratual(v.percentual);
  const usaPisoPercentual = Boolean(selecionado?.percentualMinimo);
  const lista = SERVICOS_OAB.filter(
    (s) =>
      (!area || s.area === area) &&
      normalizarBusca(`${s.servico} ${s.grupo} ${s.area}`).includes(normalizarBusca(busca)),
  );
  const set = <K extends keyof EntradaOrcamento>(k: K, valor: EntradaOrcamento[K]) => {
    setV((anterior) => ({ ...anterior, [k]: valor }));
    setResultado(null);
    setErro("");
  };
  const trocarServico = (id: string) => {
    setV((old) => ({ ...old, servicoId: id, conferido: false, pisoManual: "" }));
    setResultado(null);
    setErro("");
  };
  function alternarPercentual(marcado: boolean) {
    setIncluirPercentual(marcado);
    if (!marcado) {
      setV((old) => {
        const entrada = { ...old, percentual: "" };
        return precisaBaseEconomica(entrada) ? entrada : { ...entrada, base: "" };
      });
      setResultado(null);
      setErro("");
    }
  }
  function calcular(e: FormEvent) {
    e.preventDefault();
    try {
      setResultado(calcularOrcamento({ ...v, base: usaBase ? v.base : "" }));
      setErro("");
    } catch (e) {
      setResultado(null);
      setErro(e instanceof Error ? e.message : "Confira os valores.");
    }
  }
  function calcularSuc(e: FormEvent) {
    e.preventDefault();
    try {
      setSuc(calcularSucumbencia(baseSuc, pctSuc));
      setErroSuc("");
    } catch (e) {
      setSuc(null);
      setErroSuc(e instanceof Error ? e.message : "Confira os valores.");
    }
  }
  async function copiar() {
    const texto =
      aba === "contratuais" && resultado && selecionado
        ? [
            "Simulação de honorários contratuais — Bronzeado Advocacia",
            `Serviço: ${selecionado.servico} — ${selecionado.grupo} (PDF p. ${selecionado.pagina})`,
            `Referência: Resolução OAB/PB 04/2024/CP; valores ${v.ano === "2024" ? "originais de 2024" : `recompostos pelo IPCA para ${v.ano}`}.`,
            `Horas: ${v.horas}; hora: R$ ${v.valorHora}; fator de complexidade do escritório: ${v.complexidade}.`,
            `Trabalho estimado: ${moeda(resultado.trabalho)}.`,
            ...(usaBase ? [`Base econômica: R$ ${v.base}.`] : []),
            ...(usaPercentual
              ? [`Percentual pretendido: ${v.percentual}% = ${moeda(resultado.percentual)}.`]
              : []),
            `Piso ${resultado.manual ? "conferido manualmente" : "calculado"}: ${moeda(resultado.piso)}.`,
            `Resultado (maior entre ${usaPercentual ? "piso, trabalho e percentual" : "piso e trabalho"}): ${moeda(resultado.sugerido)}.`,
            ...resultado.alertas.map((a) => `Atenção: ${a}`),
            "Estimativa de honorários, sem despesas processuais. Conferir escopo e condições antes da contratação.",
          ].join("\n")
        : aba === "sucumbenciais" && suc !== null
          ? `Simulação de sucumbência — Bronzeado Advocacia\n${tipoBase}: R$ ${baseSuc}\nPercentual: ${pctSuc}%\nHonorários estimados: ${moeda(suc)}\nEstimativa bruta, dependente da decisão e da base aplicável. Verba separada dos honorários contratuais.`
          : "";
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      toast.success("Resumo copiado.");
    } catch {
      toast.error(
        "Não foi possível copiar. Você pode selecionar o resultado e copiá-lo manualmente.",
      );
    }
  }
  async function exportar(
    formato: "pdf" | "word" = "pdf",
    destino: DestinoPdfContratual = "cliente",
  ) {
    const dados: DadosPdf | null =
      aba === "contratuais" && resultado && selecionado
        ? {
            tipo: "contratual",
            destino,
            entrada: { ...v, base: usaBase ? v.base : "" },
            resultado,
            servico: selecionado,
            identificacao: { ...identificacao },
            emitidoEm: new Date(),
          }
        : aba === "sucumbenciais" && suc !== null
          ? {
              tipo: "sucumbencial",
              base: baseSuc,
              tipoBase,
              percentual: pctSuc,
              valor: suc,
              identificacao: { ...identificacao },
              emitidoEm: new Date(),
            }
          : null;
    if (!dados || exportando || (formato === "word" && dados.tipo !== "contratual")) return;
    setExportando(true);
    try {
      if (formato === "word" && dados.tipo === "contratual") {
        const { baixarOrcamentoWord } = await import("@/lib/orcamento-word");
        await baixarOrcamentoWord(dados);
      } else {
        const { baixarOrcamentoPdf } = await import("@/lib/orcamento-pdf");
        await baixarOrcamentoPdf(dados);
      }
      toast.success("Arquivo gerado. Confira os downloads do navegador.");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Não foi possível gerar o arquivo. Tente novamente.",
      );
    } finally {
      setExportando(false);
    }
  }
  function opcoesDeExportacao() {
    return (
      <div className="space-y-3 border-t border-border pt-4">
        <details className="rounded-md border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium">Dados do orçamento (opcionais)</summary>
          <div className="mt-3 space-y-3">
            <Field label="Cliente / interessado">
              <input
                maxLength={150}
                className={inputCls}
                value={identificacao.cliente}
                onChange={(e) => setIdentificacao((old) => ({ ...old, cliente: e.target.value }))}
              />
            </Field>
            <Field label="Profissional responsável">
              <input
                maxLength={150}
                className={inputCls}
                value={identificacao.profissional}
                onChange={(e) =>
                  setIdentificacao((old) => ({ ...old, profissional: e.target.value }))
                }
              />
            </Field>
            <Field label="Inscrição OAB/UF">
              <input
                maxLength={60}
                className={inputCls}
                placeholder="Informe somente se aplicável"
                value={identificacao.oab}
                onChange={(e) => setIdentificacao((old) => ({ ...old, oab: e.target.value }))}
              />
            </Field>
          </div>
        </details>
        <div className="flex flex-wrap gap-2">
          <Button variant="copper" disabled={exportando} onClick={() => exportar()}>
            <FileDown className="h-4 w-4" />
            {exportando
              ? "Gerando arquivo…"
              : aba === "contratuais"
                ? "Gerar PDF para o cliente"
                : "Gerar PDF da estimativa"}
          </Button>
          {aba === "contratuais" && (
            <>
              <Button variant="outline" disabled={exportando} onClick={() => exportar("word")}>
                <FileDown className="h-4 w-4" />
                Baixar Word editável
              </Button>
              <Button
                variant="outline"
                disabled={exportando}
                onClick={() => exportar("pdf", "interno")}
              >
                <FileDown className="h-4 w-4" />
                Gerar memória de cálculo em PDF
              </Button>
              <Button
                variant="outline"
                disabled={exportando}
                onClick={() => exportar("word", "interno")}
              >
                <FileDown className="h-4 w-4" />
                Baixar memória de cálculo em Word
              </Button>
            </>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Calculadora de orçamentos"
        subtitle="Planeje a cobrança com base no trabalho e na referência da OAB/PB."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              setV(vazio());
              setIncluirPercentual(false);
              setArea("");
              setBusca("");
              setResultado(null);
              setErro("");
              setBaseSuc("");
              setPctSuc("10");
              setTipoBase("Valor da causa");
              setSuc(null);
              setErroSuc("");
              setIdentificacao({ cliente: "", profissional: "", oab: "" });
            }}
          >
            Limpar cálculos
          </Button>
        }
      />
      <div
        role="tablist"
        aria-label="Modalidade de honorários"
        className="flex flex-wrap gap-2"
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
          e.preventDefault();
          const proxima =
            e.key === "Home"
              ? "contratuais"
              : e.key === "End"
                ? "sucumbenciais"
                : aba === "contratuais"
                  ? "sucumbenciais"
                  : "contratuais";
          setAba(proxima);
          document.getElementById(`tab-${proxima}`)?.focus();
        }}
      >
        <Button
          id="tab-contratuais"
          tabIndex={aba === "contratuais" ? 0 : -1}
          role="tab"
          aria-selected={aba === "contratuais"}
          aria-controls="painel-contratuais"
          variant={aba === "contratuais" ? "copper" : "outline"}
          onClick={() => setAba("contratuais")}
        >
          <Clock3 className="h-4 w-4" />
          Honorários contratuais
        </Button>
        <Button
          id="tab-sucumbenciais"
          tabIndex={aba === "sucumbenciais" ? 0 : -1}
          role="tab"
          aria-selected={aba === "sucumbenciais"}
          aria-controls="painel-sucumbenciais"
          variant={aba === "sucumbenciais" ? "copper" : "outline"}
          onClick={() => setAba("sucumbenciais")}
        >
          <Scale className="h-4 w-4" />
          Honorários sucumbenciais
        </Button>
      </div>
      {aba === "contratuais" ? (
        <div
          id="painel-contratuais"
          role="tabpanel"
          aria-labelledby="tab-contratuais"
          className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]"
        >
          <Panel title="Monte o orçamento" className="min-w-0">
            <form onSubmit={calcular} className="space-y-4">
              <div className="space-y-3">
                <SeletorArea
                  areas={areas}
                  valor={area}
                  onChange={(a) => {
                    setArea(a);
                    setBusca("");
                    trocarServico("");
                  }}
                />
                <Field label="Buscar serviço">
                  <input
                    type="search"
                    className={inputCls}
                    value={busca}
                    placeholder="Ex.: consulta, divórcio, defesa…"
                    onChange={(e) => {
                      setBusca(e.target.value);
                      trocarServico("");
                    }}
                  />
                </Field>
              </div>
              <SeletorServico
                key={`${area}|${busca}`}
                servicos={lista}
                valor={v.servicoId}
                onChange={trocarServico}
              />
              {selecionado && (
                <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-sm">
                  <p className="font-medium break-words">{selecionado.servico}</p>
                  {selecionado.grupo && (
                    <p className="text-xs text-muted-foreground break-words">{selecionado.grupo}</p>
                  )}
                  <p>
                    Referência original: {selecionado.valorTexto || "Sem valor fixo nesta linha"}
                    {selecionado.percentualTexto ? ` · mínimo: ${selecionado.percentualTexto}` : ""}
                    {selecionado.maximoTexto ? ` · máximo: ${selecionado.maximoTexto}` : ""}
                  </p>
                  <a
                    className="inline-flex items-center gap-1 text-copper underline"
                    href={`${FONTE_OAB}#page=${selecionado.pagina}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Conferir serviço e condições no PDF · página {selecionado.pagina}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>
              )}
              <Field label="Ano dos valores de referência">
                <select
                  className={inputCls}
                  value={v.ano}
                  onChange={(e) => {
                    const ano = e.target.value as AnoTabela;
                    setV((old) => ({
                      ...old,
                      ano,
                      valorHora: valorInput(atualizarPiso(53085, ano)),
                      pisoManual: "",
                      conferido: false,
                    }));
                    setResultado(null);
                    setErro("");
                  }}
                >
                  <option value="2026">2026 — recomposição calculada por IPCA</option>
                  <option value="2025">2025 — recomposição calculada por IPCA</option>
                  <option value="2024">2024 — valores originais do PDF</option>
                </select>
              </Field>
              <p className="text-xs text-muted-foreground">
                A tabela enviada é de 2024. Para 2025 e 2026, o app aplica o art. 14 com IPCA de
                2024 (4,83%) e de 2025 (4,26%), respectivamente. São valores calculados, com
                arredondamento anual em centavos; confira eventuais novas resoluções antes de
                contratar. Ao trocar o ano, a referência de hora é atualizada.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Horas estimadas de trabalho">
                  <input
                    required
                    inputMode="decimal"
                    className={inputCls}
                    value={v.horas}
                    onChange={(e) => set("horas", e.target.value)}
                  />
                </Field>
                <Field label="Valor da hora (R$)">
                  <input
                    required
                    inputMode="decimal"
                    className={inputCls}
                    value={v.valorHora}
                    onChange={(e) => set("valorHora", e.target.value)}
                  />
                </Field>
                <Field label="Complexidade do trabalho">
                  <select
                    className={inputCls}
                    value={v.complexidade}
                    onChange={(e) => set("complexidade", e.target.value)}
                  >
                    <option value="1">Habitual — fator 1,00</option>
                    <option value="1,25">Moderada — fator 1,25</option>
                    <option value="1,5">Elevada — fator 1,50</option>
                    <option value="2">Muito elevada — fator 2,00</option>
                  </select>
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">
                O escritório define o fator de complexidade para estimar o trabalho.
              </p>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={incluirPercentual}
                  onChange={(e) => alternarPercentual(e.target.checked)}
                />
                Incluir percentual contratual no orçamento (opcional)
              </label>
              {(incluirPercentual || usaBase) && (
                <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
                  {incluirPercentual && (
                    <Field label="Percentual contratual pretendido (%)">
                      <input
                        inputMode="decimal"
                        className={inputCls}
                        placeholder="Ex.: 20"
                        value={v.percentual}
                        onChange={(e) => set("percentual", e.target.value)}
                      />
                    </Field>
                  )}
                  <Field label="Base econômica para os percentuais (R$)">
                    <input
                      required={usaBase}
                      inputMode="decimal"
                      className={inputCls}
                      placeholder="Ex.: 50.000,00"
                      value={v.base}
                      onChange={(e) => {
                        set("base", e.target.value);
                        setV((old) => ({ ...old, conferido: false }));
                      }}
                    />
                  </Field>
                  <p className="text-xs text-muted-foreground">
                    {usaPisoPercentual
                      ? "O serviço selecionado tem piso percentual. Informe a base para calcular esse mínimo."
                      : v.quotaLitis
                        ? "Informe a base para conferir os limites da remuneração pelo êxito."
                        : "Preencha os dois valores para aplicar o percentual. Por exemplo, 20% de R$ 10.000,00 são R$ 2.000,00."}
                  </p>
                </div>
              )}
              {selecionado && (selecionado.especial || selecionado.percentualMinimo) ? (
                <div className="space-y-3">
                  {selecionado.especial && (
                    <>
                      <Aviso>
                        Este item tem condição específica. Confira o PDF, monte a base correta e
                        informe o piso completo para o ano escolhido, incluindo parcelas, acréscimos
                        e unidades aplicáveis.
                      </Aviso>
                      <Field label="Piso completo conferido no PDF, no ano escolhido (R$)">
                        <input
                          inputMode="decimal"
                          required
                          className={inputCls}
                          value={v.pisoManual}
                          onChange={(e) => {
                            set("pisoManual", e.target.value);
                            setV((old) => ({ ...old, conferido: false }));
                          }}
                        />
                      </Field>
                    </>
                  )}
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={v.conferido}
                      onChange={(e) => set("conferido", e.target.checked)}
                    />
                    {usaBase
                      ? "Conferi no PDF a base econômica e as condições deste serviço."
                      : "Conferi no PDF as condições deste serviço."}
                  </label>
                </div>
              ) : null}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={v.quotaLitis}
                  onChange={(e) => set("quotaLitis", e.target.checked)}
                />
                A remuneração depende do êxito (quota litis).
              </label>
              {erro && (
                <p
                  role="alert"
                  className="rounded-md bg-destructive/10 p-3 text-sm text-destructive"
                >
                  {erro}
                </p>
              )}
              <Button type="submit" variant="copper">
                <Calculator className="h-4 w-4" />
                Calcular orçamento
              </Button>
            </form>
          </Panel>
          <Panel title="Estimativa de cobrança" className="min-w-0 xl:sticky xl:top-24">
            {resultado ? (
              <div className="space-y-4" aria-live="polite">
                <div className="min-w-0 rounded-lg border border-copper/30 bg-copper/5 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {resultado.alertas.length
                      ? "Resultado para revisão"
                      : "Referência para o orçamento"}
                  </p>
                  <p className="mt-2 font-display text-3xl font-semibold text-copper sm:text-4xl">
                    <Valor value={resultado.sugerido} />
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {usaPercentual
                      ? "Prevalece o maior valor entre o piso, o trabalho estimado e o percentual pretendido."
                      : "Prevalece o maior valor entre o piso e o trabalho estimado."}
                  </p>
                </div>
                <table className="w-full table-fixed text-sm">
                  <caption className="mb-2 text-left font-medium">Memória do cálculo</caption>
                  <tbody className="divide-y divide-border">
                    {[
                      ["Piso fixo recomposto", resultado.pisoFixo],
                      ...(usaPisoPercentual
                        ? [["Percentual mínimo sobre a base", resultado.pisoPercentual]]
                        : []),
                      [
                        resultado.manual
                          ? "Piso completo conferido por você"
                          : "Piso considerado (maior mínimo)",
                        resultado.piso,
                      ],
                      ["Horas × valor/hora × complexidade", resultado.trabalho],
                      ...(usaPercentual
                        ? [["Percentual contratual pretendido", resultado.percentual]]
                        : []),
                    ].map(([label, val]) => (
                      <tr key={String(label)}>
                        <th
                          scope="row"
                          className="w-3/5 py-3 pr-2 text-left font-normal break-words"
                        >
                          {label}
                        </th>
                        <td className="py-3 text-right font-medium">
                          <Valor value={Number(val)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {usaBase && v.base && (
                  <p className="text-xs text-muted-foreground">
                    O resultado representa{" "}
                    {resultado.percentualBase.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}
                    % da base econômica informada.
                  </p>
                )}
                <p className="rounded-md bg-muted p-3 text-sm">
                  Critério que definiu o resultado:{" "}
                  {[
                    resultado.sugerido === resultado.piso ? "piso de referência" : "",
                    resultado.sugerido === resultado.trabalho ? "horas e complexidade" : "",
                    usaPercentual && resultado.sugerido === resultado.percentual
                      ? "percentual pretendido"
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" e ")}
                  .
                  {(usaPercentual || usaPisoPercentual) &&
                  Math.max(resultado.percentual, resultado.pisoPercentual) < resultado.sugerido
                    ? " O valor percentual ficou abaixo do critério vencedor; por isso, alterar a base pode não mudar o total."
                    : ""}
                </p>
                {resultado.alertas.map((a) => (
                  <Aviso key={a}>{a}</Aviso>
                ))}
                <p className="text-xs text-muted-foreground">
                  Honorários sem custas, deslocamento ou outras despesas. Confira se o escopo
                  abrange apenas um ato, uma fase ou todo o serviço. Recursos e incidentes podem
                  exigir contratação própria.
                </p>
                <Button variant="outline" onClick={copiar}>
                  <Copy className="h-4 w-4" />
                  Copiar resumo do cálculo
                </Button>
                {opcoesDeExportacao()}
              </div>
            ) : (
              <div className="space-y-3 py-8 text-sm text-muted-foreground">
                <Calculator className="h-9 w-9 text-copper/70" />
                <p>Escolha o serviço, estime o trabalho e clique em Calcular orçamento.</p>
                <p>
                  Você verá o piso de referência e quanto o tempo e a complexidade representam na
                  cobrança.
                </p>
              </div>
            )}
          </Panel>
        </div>
      ) : (
        <div
          id="painel-sucumbenciais"
          role="tabpanel"
          aria-labelledby="tab-sucumbenciais"
          className="grid items-start gap-5 lg:grid-cols-2"
        >
          <Panel title="Simular honorários sucumbenciais" className="min-w-0">
            <form className="space-y-4" onSubmit={calcularSuc}>
              <Field label="Base de cálculo">
                <select
                  className={inputCls}
                  value={tipoBase}
                  onChange={(e) => {
                    setTipoBase(e.target.value);
                    setSuc(null);
                  }}
                >
                  <option>Valor da causa</option>
                  <option>Valor da condenação</option>
                  <option>Proveito econômico</option>
                </select>
              </Field>
              <Field label={`${tipoBase} (R$)`}>
                <input
                  required
                  inputMode="decimal"
                  className={inputCls}
                  placeholder="Ex.: 50.000,00"
                  value={baseSuc}
                  onChange={(e) => {
                    setBaseSuc(e.target.value);
                    setSuc(null);
                    setErroSuc("");
                  }}
                />
              </Field>
              <Field label="Percentual de sucumbência (%)">
                <input
                  required
                  inputMode="decimal"
                  className={inputCls}
                  value={pctSuc}
                  onChange={(e) => {
                    setPctSuc(e.target.value);
                    setSuc(null);
                    setErroSuc("");
                  }}
                />
              </Field>
              <p className="text-sm text-muted-foreground">
                Informe o percentual fixado ou que deseja simular. A calculadora aplica esse
                percentual à base escolhida.
              </p>
              <Aviso>
                O valor da causa nem sempre é a base aplicável. No CPC, a regra geral considera
                condenação, proveito econômico ou, quando este não puder ser mensurado, o valor
                atualizado da causa. A decisão e o regime específico do processo prevalecem.
              </Aviso>
              {erroSuc && (
                <p role="alert" className="text-sm text-destructive">
                  {erroSuc}
                </p>
              )}
              <Button type="submit" variant="copper">
                <Calculator className="h-4 w-4" />
                Calcular sucumbência
              </Button>
            </form>
          </Panel>
          <Panel title="Honorários a receber — estimativa" className="min-w-0">
            <div className="space-y-4" aria-live="polite">
              {suc !== null ? (
                <>
                  <div className="rounded-lg border border-copper/30 bg-copper/5 p-4">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">
                      Honorários sucumbenciais estimados
                    </p>
                    <p className="mt-2 font-display text-3xl font-semibold text-copper sm:text-4xl">
                      <Valor value={suc} />
                    </p>
                    <p className="mt-2 text-sm">
                      {tipoBase}: R$ {baseSuc} × {pctSuc}%
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Valor bruto estimado, sem atualização monetária, juros, tributos ou divisão
                    entre profissionais. O cálculo não representa recebimento confirmado.
                  </p>
                  <Button variant="outline" onClick={copiar}>
                    <Copy className="h-4 w-4" />
                    Copiar resumo do cálculo
                  </Button>
                  {opcoesDeExportacao()}
                </>
              ) : (
                <p className="py-8 text-sm text-muted-foreground">
                  Preencha o valor e o percentual para visualizar quanto corresponde à sucumbência.
                </p>
              )}
              <p className="text-sm">
                A sucumbência é uma verba autônoma. Este resultado não é descontado automaticamente
                do crédito do cliente nem dos honorários contratuais.
              </p>
              <a
                className="text-sm text-copper underline"
                href={FONTE_CPC}
                target="_blank"
                rel="noopener noreferrer"
              >
                Consultar o art. 85 do CPC
              </a>
            </div>
          </Panel>
        </div>
      )}
      <details className="rounded-lg border border-border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-medium text-primary">
          Fontes e critérios da calculadora
        </summary>
        <div className="mt-3 space-y-3 text-muted-foreground">
          <p>
            Referência: Resolução OAB/PB 04/2024/CP, aprovada em 11/06/2024 e republicada em
            02/12/2024. O catálogo contém linhas de serviço de 25 seções do PDF. Serviços com
            condições específicas exigem piso conferido manualmente. A referência original e a
            página ficam visíveis na seleção.
          </p>
          <p>
            Art. 9º: compara valor fixo e percentual mínimo e considera o maior, conforme o caso.
            Art. 14: recomposição anual pela variação positiva do IPCA. Os fatores de complexidade
            são escolhas do escritório; a resolução não fixa esses multiplicadores. Os valores
            recompostos não são apresentados como uma nova tabela publicada pela OAB.
          </p>
          <div className="flex flex-wrap gap-4">
            <a
              href={FONTE_OAB}
              target="_blank"
              rel="noopener noreferrer"
              className="text-copper underline"
            >
              Tabela enviada · OAB/PB
            </a>
            <a
              href="https://www.oabpb.org.br/resolucoes"
              target="_blank"
              rel="noopener noreferrer"
              className="text-copper underline"
            >
              Conferir novas resoluções
            </a>
            <a
              href={FONTE_IPCA}
              target="_blank"
              rel="noopener noreferrer"
              className="text-copper underline"
            >
              IPCA anual · IBGE
            </a>
          </div>
          <p>
            Esta tela faz simulações e mantém o preenchimento apenas enquanto estiver aberta. Não
            cria lançamentos no Financeiro nem salva orçamentos no banco.
          </p>
        </div>
      </details>
    </div>
  );
}
