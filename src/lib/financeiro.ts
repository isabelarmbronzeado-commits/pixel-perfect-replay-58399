import type { Tables } from "@/integrations/supabase/types";

export type Movimento = Tables<"fin_movimentos">;
export type Parcela = Tables<"fin_parcelas"> & { fin_movimentos: Movimento[] };
export type Lancamento = Omit<Tables<"fin_lancamentos">, "proprietario_id"> & {
  proprietario_id?: string;
  fin_parcelas: Parcela[];
  clientes: { nome: string } | null;
  processos: {
    id: string;
    titulo: string;
    numero: string | null;
    area: string | null;
    arquivado: boolean;
    status: string;
  } | null;
  profiles: { nome_completo: string; email: string } | null;
};
export type ParcelaComLancamento = Parcela & { lancamento: Lancamento };
export const TIPO_HONORARIO: Readonly<Record<string, string>> = {
  consulta: "Consulta",
  contratual: "Contratual",
  exito: "Êxito",
  outro: "Outro",
} as const;
export const MAX_CENTAVOS = 1_000_000_000_000;
export const moeda = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const valorInput = (centavos: number) => (centavos / 100).toFixed(2).replace(".", ",");
// Entrada brasileira explícita, sem ponto flutuante em somas/divisão de parcelas.
export function lerCentavos(texto: string): number | null {
  const s = texto.trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s)) return null;
  const [inteiro = "", fracao = ""] = s.replaceAll(".", "").split(",");
  const n = Number(inteiro) * 100 + Number(fracao.padEnd(2, "0"));
  return Number.isSafeInteger(n) && n > 0 && n <= MAX_CENTAVOS ? n : null;
}
export function dataValida(dia: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
  const d = new Date(`${dia}T12:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === dia;
}
// Todo mês usa o dia original: 31/jan -> 28/fev -> 31/mar.
export function vencimentoMensal(base: string, meses: number) {
  const [ano = 0, mes = 1, dia = 1] = base.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1 + meses, 1, 12));
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return d.toISOString().slice(0, 10);
}
export function gerarParcelas(total: number, quantidade: number, primeiro: string) {
  if (
    !Number.isSafeInteger(total) ||
    total < 1 ||
    !Number.isInteger(quantidade) ||
    quantidade < 1 ||
    quantidade > 60 ||
    total < quantidade ||
    !dataValida(primeiro)
  )
    return [];
  const base = Math.floor(total / quantidade),
    sobra = total % quantidade;
  return Array.from({ length: quantidade }, (_, i) => ({
    valor_centavos: base + (i < sobra ? 1 : 0),
    vencimento: vencimentoMensal(primeiro, i),
  }));
}
export const efetivos = (p: Parcela) => p.fin_movimentos.filter((m) => !m.estornado_em);
export const recebidoParcela = (p: Parcela) =>
  efetivos(p).reduce((s, m) => s + m.valor_centavos, 0);
export const saldoBruto = (p: Parcela) => Math.max(0, p.valor_centavos - recebidoParcela(p));
export const saldoAberto = (p: Parcela) => (p.cancelado_em ? 0 : saldoBruto(p));
export function parcelasDe(lancamentos: Lancamento[]): ParcelaComLancamento[] {
  return lancamentos.flatMap((l) => l.fin_parcelas.map((p) => ({ ...p, lancamento: l })));
}
export function statusParcela(p: Parcela, hoje: string) {
  if (p.cancelado_em) return "Cancelado";
  if (saldoBruto(p) === 0) return "Quitado";
  if (p.vencimento < hoje) return recebidoParcela(p) > 0 ? "Parcial · vencido" : "Vencido";
  return recebidoParcela(p) > 0 ? "Parcial" : "Em aberto";
}
export type PeriodoCaixa = { inicio: string; fim: string };
export const dentro = (dia: string, periodo: PeriodoCaixa) =>
  dia >= periodo.inicio && dia <= periodo.fim;
export function periodoValido(p: PeriodoCaixa) {
  if (!dataValida(p.inicio) || !dataValida(p.fim) || p.inicio > p.fim) return false;
  const meses =
    (Number(p.fim.slice(0, 4)) - Number(p.inicio.slice(0, 4))) * 12 +
    Number(p.fim.slice(5, 7)) -
    Number(p.inicio.slice(5, 7));
  return meses < 24;
}
export function resumoFinanceiro(lancamentos: Lancamento[], periodo: PeriodoCaixa, hoje: string) {
  let recebido = 0,
    despesas = 0,
    aReceber = 0,
    aPagar = 0,
    vencido = 0,
    terceirosEntradas = 0,
    terceirosSaidas = 0,
    honorariosRecebidos = 0,
    cancelado = 0;
  for (const p of parcelasDe(lancamentos)) {
    const l = p.lancamento;
    const valorRecebido = recebidoParcela(p),
      saldo = saldoAberto(p);
    if (l.origem === "honorarios") {
      aReceber += saldo;
      honorariosRecebidos += valorRecebido;
      if (p.cancelado_em) cancelado += saldoBruto(p);
      if (p.vencimento < hoje) vencido += saldo;
    } else if (l.origem === "despesa") aPagar += saldo;
    for (const m of efetivos(p)) {
      if (l.origem === "terceiros") {
        if (l.natureza === "receber") terceirosEntradas += m.valor_centavos;
        else terceirosSaidas += m.valor_centavos;
      } else if (dentro(m.data_efetiva, periodo)) {
        if (l.natureza === "receber") recebido += m.valor_centavos;
        else despesas += m.valor_centavos;
      }
    }
  }
  return {
    recebido,
    despesas,
    resultado: recebido - despesas,
    aReceber,
    aPagar,
    vencido,
    terceirosSaldo: terceirosEntradas - terceirosSaidas,
    terceirosEntradas,
    terceirosSaidas,
    honorariosRecebidos,
    cancelado,
  };
}
export function dadosGraficos(lancamentos: Lancamento[], periodo: PeriodoCaixa, hoje: string) {
  const meses = new Map<string, { mes: string; entradas: number; saidas: number }>();
  if (periodoValido(periodo)) {
    const inicio = `${periodo.inicio.slice(0, 7)}-01`;
    for (let i = 0; i < 24; i++) {
      const dia = vencimentoMensal(inicio, i),
        mes = dia.slice(0, 7);
      if (mes > periodo.fim.slice(0, 7)) break;
      meses.set(mes, { mes: `${mes.slice(5, 7)}/${mes.slice(0, 4)}`, entradas: 0, saidas: 0 });
    }
  }
  const areas = new Map<string, { nome: string; recebido: number; aReceber: number }>();
  const tipos = Object.entries(TIPO_HONORARIO).map(([tipo, nome]) => ({
    tipo,
    nome,
    recebido: 0,
    aReceber: 0,
  }));
  for (const p of parcelasDe(lancamentos)) {
    const l = p.lancamento;
    if (l.origem === "honorarios") {
      const nome = p.lancamento.processos?.area?.trim() || "Sem área vinculada";
      const area = areas.get(nome) ?? { nome, recebido: 0, aReceber: 0 };
      area.recebido += recebidoParcela(p);
      area.aReceber += saldoAberto(p);
      areas.set(nome, area);
      const t = tipos.find((t) => t.tipo === l.tipo_honorario);
      if (t) {
        t.recebido += recebidoParcela(p);
        t.aReceber += saldoAberto(p);
      }
    }
    if (l.origem === "terceiros") continue;
    for (const m of efetivos(p)) {
      if (!dentro(m.data_efetiva, periodo)) continue;
      const mes = meses.get(m.data_efetiva.slice(0, 7));
      if (mes) {
        if (l.natureza === "receber") mes.entradas += m.valor_centavos;
        else mes.saidas += m.valor_centavos;
      }
    }
  }
  const r = resumoFinanceiro(lancamentos, periodo, hoje);
  return {
    meses: [...meses.values()],
    tipos,
    areas: [...areas.values()].sort((a, b) => a.nome.localeCompare(b.nome)),
    composicao: [
      { nome: "Recebido", valor: r.honorariosRecebidos },
      { nome: "A receber", valor: r.aReceber },
    ],
  };
}
export function erroFinanceiro(e: unknown) {
  const code = (e as { code?: string })?.code;
  if (["PGRST202", "PGRST205", "42P01", "42883", "PGRST200"].includes(code ?? ""))
    return "Falta instalar a atualização 0008_financeiro.sql no banco do hub.";
  if (code === "42501") return "O financeiro está restrito à Administradora ativa.";
  if (code === "22003")
    return "O valor supera o saldo atual da parcela. Atualize a tela e confira os pagamentos já registrados.";
  if (code === "22023")
    return (e as { message?: string }).message || "Confira os dados informados.";
  if (code === "23503")
    return "O cliente, processo ou responsável não está mais disponível. Atualize a página.";
  return "Não foi possível salvar. Confira a conexão e tente novamente; o mesmo pedido não será duplicado.";
}
export function celulaCSV(value: unknown) {
  let s = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
  return `"${s.replaceAll('"', '""')}"`;
}
export function baixarCSV(nome: string, linhas: unknown[][]) {
  const blob = new Blob(
    ["\uFEFF" + linhas.map((linha) => linha.map(celulaCSV).join(";")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
