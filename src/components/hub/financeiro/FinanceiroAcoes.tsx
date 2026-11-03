import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useRelogioSP } from "@/hooks/use-prazos";
import {
  lerCentavos,
  valorInput,
  moeda,
  saldoAberto,
  dataValida,
  erroFinanceiro,
  type ParcelaComLancamento,
  type Movimento,
} from "@/lib/financeiro";
import { Button, Field, inputCls } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
export type AcaoFinanceira =
  | { tipo: "registrar" | "cancelar" | "vencimento"; parcela: ParcelaComLancamento }
  | { tipo: "estornar"; parcela: ParcelaComLancamento; movimento: Movimento };
export function FinanceiroAcoes({ acao, onClose }: { acao: AcaoFinanceira; onClose: () => void }) {
  const qc = useQueryClient();
  const agora = useRelogioSP();
  const chave = useRef(crypto.randomUUID());
  const [valor, setValor] = useState(valorInput(saldoAberto(acao.parcela)));
  const [data, setData] = useState(
    acao.tipo === "vencimento" ? acao.parcela.vencimento : agora.dia,
  );
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const titulos = {
    registrar:
      acao.parcela.lancamento.natureza === "receber"
        ? "Registrar recebimento"
        : "Registrar pagamento",
    estornar: "Estornar registro",
    cancelar: "Cancelar saldo restante",
    vencimento: "Alterar vencimento",
  };
  const salvar = useMutation({
    mutationFn: async () => {
      const id = acao.parcela.id;
      const result =
        acao.tipo === "registrar"
          ? await supabase.rpc("fin_registrar_movimento", {
              p_id: chave.current,
              p_parcela: id,
              p_valor: lerCentavos(valor)!,
              p_data: data,
              p_observacoes: motivo,
            })
          : acao.tipo === "estornar"
            ? await supabase.rpc("fin_estornar_movimento", {
                p_id: acao.movimento.id,
                p_motivo: motivo,
              })
            : acao.tipo === "cancelar"
              ? await supabase.rpc("fin_cancelar_saldo", { p_id: id, p_motivo: motivo })
              : await supabase.rpc("fin_alterar_vencimento", { p_id: id, p_data: data });
      if (result.error) throw result.error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["financeiro"] });
      toast.success("Registro financeiro atualizado.");
      onClose();
    },
    onError: (e) => setErro(erroFinanceiro(e)),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (salvar.isPending) return;
    setErro(null);
    if (acao.tipo === "registrar") {
      const cent = lerCentavos(valor);
      if (cent === null) return setErro("Informe um valor positivo em reais. Ex.: 400,00.");
      if (cent > saldoAberto(acao.parcela))
        return setErro("O valor não pode superar o saldo em aberto.");
      if (!dataValida(data) || data > agora.dia)
        return setErro("Informe a data efetiva de um pagamento já realizado, sem data futura.");
    } else if (acao.tipo === "vencimento") {
      if (!dataValida(data)) return setErro("Informe um vencimento válido.");
    } else if (motivo.trim().length < 3)
      return setErro("Informe uma justificativa com pelo menos três caracteres.");
    salvar.mutate();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !salvar.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{titulos[acao.tipo]}</DialogTitle>
          <DialogDescription>
            {acao.parcela.lancamento.descricao} · Parcela {acao.parcela.numero}/
            {acao.parcela.lancamento.numero_parcelas}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <fieldset className="space-y-3" disabled={salvar.isPending}>
            {acao.tipo === "registrar" && (
              <>
                <p className="rounded-md bg-muted p-3 text-sm">
                  Saldo disponível: <strong>{moeda(saldoAberto(acao.parcela))}</strong>. Informe
                  apenas o valor efetivamente pago; pode ser parcial.
                </p>
                <Field label="Valor efetivo (R$) *">
                  <input
                    required
                    inputMode="decimal"
                    className={inputCls}
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                  />
                </Field>
              </>
            )}
            {(acao.tipo === "registrar" || acao.tipo === "vencimento") && (
              <Field label={acao.tipo === "registrar" ? "Data efetiva *" : "Novo vencimento *"}>
                <input
                  required
                  type="date"
                  max={acao.tipo === "registrar" ? agora.dia : undefined}
                  className={inputCls}
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                />
              </Field>
            )}
            {acao.tipo === "estornar" && (
              <p className="rounded-md bg-muted p-3 text-sm">
                O registro de {moeda(acao.movimento.valor_centavos)} ficará marcado como estornado e
                sairá dos totais. Isso corrige o controle interno; não realiza transferência
                bancária.
              </p>
            )}
            {acao.tipo === "cancelar" && (
              <p className="rounded-md bg-muted p-3 text-sm">
                O saldo restante de {moeda(saldoAberto(acao.parcela))} deixará de ser cobrado ou
                previsto para pagamento. Valores já pagos permanecem no histórico e no caixa. Não há
                reabertura de saldo cancelado nesta versão.
              </p>
            )}
            {acao.tipo !== "vencimento" && (
              <Field label={acao.tipo === "registrar" ? "Observações" : "Justificativa *"}>
                <textarea
                  required={acao.tipo !== "registrar"}
                  maxLength={10000}
                  rows={3}
                  className={inputCls}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </Field>
            )}
          </fieldset>
          {erro && (
            <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {erro}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={salvar.isPending} onClick={onClose}>
              Voltar
            </Button>
            <Button
              variant={acao.tipo === "estornar" || acao.tipo === "cancelar" ? "danger" : "primary"}
              type="submit"
              disabled={salvar.isPending}
            >
              {salvar.isPending ? "Salvando…" : "Confirmar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
