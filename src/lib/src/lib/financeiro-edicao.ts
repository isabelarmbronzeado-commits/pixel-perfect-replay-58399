import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  dataValida,
  lerCentavos,
  recebidoParcela,
  MAX_CENTAVOS,
  type Lancamento,
} from "./financeiro";
export type LinhaEdicao = { valor: string; vencimento: string };
export function parcelasParaEdicao(l: Lancamento, linhas: LinhaEdicao[]) {
  if (linhas.length !== l.fin_parcelas.length || !linhas.length)
    throw new Error("Confira todas as parcelas do lançamento.");
  const parcelas = linhas.map((linha, i) => {
    const p = l.fin_parcelas[i]!;
    const valor = lerCentavos(linha.valor);
    if (valor === null || !dataValida(linha.vencimento))
      throw new Error("Cada parcela precisa de valor positivo e vencimento válido.");
    if (p.cancelado_em && (valor !== p.valor_centavos || linha.vencimento !== p.vencimento))
      throw new Error("Parcelas canceladas ficam preservadas.");
    const recebido = recebidoParcela(p);
    if (valor < recebido)
      throw new Error(
        `O valor da parcela ${p.numero} não pode ser menor que o total já recebido ou pago.`,
      );
    return {
      id: p.id,
      valor_centavos: valor,
      vencimento: linha.vencimento,
      versao: p.updated_at,
      recebido_centavos: recebido,
    };
  });
  if (parcelas.reduce((s, p) => s + p.valor_centavos, 0) > MAX_CENTAVOS)
    throw new Error("A soma das parcelas ultrapassa o limite permitido.");
  return parcelas;
}
type Banco = Database & {
  public: Database["public"] & {
    Functions: Database["public"]["Functions"] & {
      fin_atualizar_lancamento: {
        Args: {
          p_operacao: string;
          p_id: string;
          p_versao: string;
          p_dados: Json;
          p_parcelas: Json;
        };
        Returns: undefined;
      };
    };
  };
};
export type ClienteEdicaoFinanceira = SupabaseClient<Banco>;
export function erroEdicaoFinanceira(e: unknown) {
  const code = (e as { code?: string })?.code;
  if (code === "40001")
    return "Este registro ou seus pagamentos mudaram enquanto você editava. Feche este formulário e abra Editar novamente para carregar a versão atual.";
  if (["42883", "PGRST202", "42P01"].includes(code ?? ""))
    return "Instale 0012_edicao_financeira.sql no banco antes de editar os valores.";
  if (code === "22003")
    return "O valor deve respeitar o que já foi recebido ou pago e o limite total permitido. Atualize o registro e confira as parcelas.";
  return null;
}
