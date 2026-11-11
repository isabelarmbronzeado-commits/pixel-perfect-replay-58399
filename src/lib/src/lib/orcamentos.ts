import tabela from "@/data/oab-pb-2024.json";
import { lerCentavos, MAX_CENTAVOS, moeda } from "./financeiro";
export const SERVICOS_OAB = tabela;
export type ServicoOAB = (typeof SERVICOS_OAB)[number];
export const FONTE_OAB =
  "https://a8daef65-7000-4bb3-bf33-4fd8bbca6800.usrfiles.com/ugd/8ef88b_7b6151d3c4564249812ff406fcf9cc12.pdf";
export const FONTE_IPCA =
  "https://agenciadenoticias.ibge.gov.br/agencia-sala-de-imprensa/2013-agencia-de-noticias/releases/45612-ipca-vai-a-0-33-em-dezembro-e-fecha-o-ano-em-4-26";
export const FONTE_CPC =
  "https://www2.camara.leg.br/legin/fed/lei/2015/lei-13105-16-marco-2015-780273-normaatualizada-pl.html";
export type AnoTabela = "2024" | "2025" | "2026";
// Inteiros e arredondamento em centavos, inclusive nos fatores de horas/IPCA.
function arredondar(n: bigint, divisor: bigint) {
  const r = (n + divisor / 2n) / divisor;
  if (r > BigInt(MAX_CENTAVOS))
    throw new Error("O cálculo excedeu o limite de R$ 10 bilhões. Revise os valores.");
  return Number(r);
}
export function atualizarPiso(centavos: number, ano: AnoTabela) {
  let n = centavos;
  if (ano !== "2024") n = arredondar(BigInt(n) * 10483n, 10000n);
  if (ano === "2026") n = arredondar(BigInt(n) * 10426n, 10000n);
  return n;
}
export function decimal100(s: string, max: number, zero = true) {
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(s.trim())) return null;
  const [i = "", d = ""] = s.trim().replace(",", ".").split(".");
  const n = Number(i) * 100 + Number(d.padEnd(2, "0"));
  return Number.isSafeInteger(n) && n <= max * 100 && n >= (zero ? 0 : 1) ? n : null;
}
function dinheiro(s: string, obrigatorio = false) {
  if (!s.trim() || /^0(?:,0{1,2})?$/.test(s.trim())) {
    if (obrigatorio) throw new Error("Informe um valor monetário maior que zero.");
    return 0;
  }
  const n = lerCentavos(s);
  if (n === null) throw new Error("Use valores em reais no formato 1.500,00, sem sinal negativo.");
  return n;
}
export type EntradaOrcamento = {
  servicoId: string;
  ano: AnoTabela;
  horas: string;
  valorHora: string;
  complexidade: string;
  base: string;
  percentual: string;
  pisoManual: string;
  conferido: boolean;
  quotaLitis: boolean;
};
export type Orcamento = {
  pisoFixo: number;
  pisoPercentual: number;
  piso: number;
  trabalho: number;
  percentual: number;
  sugerido: number;
  percentualBase: number;
  alertas: string[];
  manual: boolean;
};
export const REFERENCIA_ORCAMENTO =
  "Referência consultada: Tabela de Honorários da OAB/PB (Resolução nº 04/2024/CP).";
export const CONDICOES_ORCAMENTO =
  "O escopo do serviço e a forma de pagamento serão definidos no contrato.";
export const DESPESAS_ORCAMENTO =
  "Custas, tributos, deslocamentos e outras despesas não estão incluídos. Recursos e outros atos fora do escopo podem ser orçados à parte.";

export function explicarHonorarios({
  entrada,
  resultado,
  servico,
}: {
  entrada: EntradaOrcamento;
  resultado: Orcamento;
  servico: ServicoOAB;
}) {
  const base = lerCentavos(entrada.base);
  const formatarPercentual = (valor: number) =>
    valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";

  if (resultado.sugerido === resultado.piso) {
    if (resultado.manual)
      return "O valor segue o mínimo conferido para as condições deste serviço.";
    if (servico.percentualMinimo && resultado.piso === resultado.pisoPercentual && base) {
      return `O valor corresponde ao percentual mínimo de ${formatarPercentual(servico.percentualMinimo)} aplicado sobre ${moeda(base)}.`;
    }
    return entrada.ano === "2024"
      ? "O valor segue o mínimo fixo indicado na tabela para este serviço."
      : `O valor segue o mínimo fixo da tabela, atualizado pelo IPCA para ${entrada.ano}.`;
  }
  const percentual = decimal100(entrada.percentual, 100);
  if (base && percentual && resultado.sugerido === resultado.percentual) {
    return `O valor corresponde ao percentual adotado neste orçamento, de ${formatarPercentual(percentual / 100)} sobre ${moeda(base)}.`;
  }
  return "O valor foi calculado com base no trabalho estimado para este serviço.";
}
export function usaPercentualContratual(percentual: string) {
  return (decimal100(percentual, 100) ?? 0) > 0;
}
export function precisaBaseEconomica(
  v: Pick<EntradaOrcamento, "servicoId" | "percentual" | "quotaLitis">,
) {
  const s = SERVICOS_OAB.find((s) => s.id === v.servicoId);
  return !!s?.percentualMinimo || usaPercentualContratual(v.percentual) || v.quotaLitis;
}
export function calcularOrcamento(v: EntradaOrcamento): Orcamento {
  const s = SERVICOS_OAB.find((s) => s.id === v.servicoId);
  if (!s) throw new Error("Selecione o serviço da tabela da OAB/PB.");
  if (!["2024", "2025", "2026"].includes(v.ano))
    throw new Error("Ano de referência não disponível.");
  const horas = decimal100(v.horas, 100000, false);
  const complexidade = decimal100(v.complexidade, 10, false);
  if (horas === null || complexidade === null || complexidade < 100)
    throw new Error(
      "Informe as horas (até 100.000) e um fator de complexidade entre 1 e 10, com até duas casas decimais.",
    );
  const valorHora = dinheiro(v.valorHora, true);
  const base = precisaBaseEconomica(v) ? dinheiro(v.base) : 0;
  const percentual = v.percentual.trim() ? decimal100(v.percentual, 100) : 0;
  if (percentual === null)
    throw new Error("Informe um percentual entre 0 e 100, com até duas casas decimais.");
  if ((percentual > 0 || s.percentualMinimo || v.quotaLitis) && base === 0)
    throw new Error("Informe a base econômica para aplicar o percentual e conferir o piso.");
  if ((s.percentualMinimo || s.especial) && !v.conferido)
    throw new Error("Confira a base e as condições deste serviço no PDF e marque a confirmação.");
  const pisoFixo = s.minimoCentavos === null ? 0 : atualizarPiso(s.minimoCentavos, v.ano);
  const pisoPercentual = s.percentualMinimo
    ? arredondar(BigInt(base) * BigInt(Math.round(s.percentualMinimo * 100)), 10000n)
    : 0;
  const piso = s.especial ? dinheiro(v.pisoManual, true) : Math.max(pisoFixo, pisoPercentual);
  if (s.especial && piso < Math.max(pisoFixo, pisoPercentual))
    throw new Error(
      "O piso conferido não pode ser inferior aos componentes mínimos identificados. Confira a base e as condições no PDF.",
    );
  const trabalho = arredondar(BigInt(horas) * BigInt(valorHora) * BigInt(complexidade), 10000n);
  const porPercentual = arredondar(BigInt(base) * BigInt(percentual), 10000n);
  const sugerido = Math.max(piso, trabalho, porPercentual);
  const alertas: string[] = [];
  if (valorHora < atualizarPiso(53085, v.ano))
    alertas.push(
      "A hora informada está abaixo da referência de hora técnica. Confira o enquadramento antes de contratar por hora.",
    );
  if (
    s.percentualMaximo &&
    base &&
    sugerido > arredondar(BigInt(base) * BigInt(Math.round(s.percentualMaximo * 100)), 10000n)
  )
    alertas.push(
      "O resultado supera o percentual máximo indicado neste item. Revise a modalidade, a base e o escopo antes de propor esse valor.",
    );
  if (base && sugerido * 2 > base)
    alertas.push(
      "Se esta base representa o proveito econômico total do cliente, o resultado exige revisão do limite do art. 5º da resolução. Não o trate como proposta validada.",
    );
  if (v.quotaLitis) {
    if (sugerido > arredondar(BigInt(base) * 3000n, 10000n))
      alertas.push(
        "O resultado excede 30% da base informada: revise o limite de quota litis previsto na resolução.",
      );
    alertas.push(
      "Quota litis: confira também a soma dos honorários contratuais e sucumbenciais em relação à vantagem do cliente (art. 7º, parágrafo único). Esta simulação não valida essa condição.",
    );
  }
  return {
    pisoFixo,
    pisoPercentual,
    piso,
    trabalho,
    percentual: porPercentual,
    sugerido,
    percentualBase: base ? (sugerido / base) * 100 : 0,
    alertas,
    manual: s.especial,
  };
}
export function calcularSucumbencia(base: string, percentual: string) {
  const b = dinheiro(base, true),
    p = decimal100(percentual, 100, false);
  if (p === null)
    throw new Error("Informe um percentual maior que zero e até 100, com até duas casas decimais.");
  return arredondar(BigInt(b) * BigInt(p), 10000n);
}
