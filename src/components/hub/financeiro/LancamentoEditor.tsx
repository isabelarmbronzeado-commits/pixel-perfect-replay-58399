import { podeEditarRegistro } from "@/lib/acesso-privado";
import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useProcessos, useOpcoesProcesso } from "@/hooks/use-processos";
import { useProfile } from "@/hooks/use-profile";
import { useRelogioSP } from "@/hooks/use-prazos";
import {
  lerCentavos,
  gerarParcelas,
  valorInput,
  moeda,
  dataValida,
  erroFinanceiro,
  TIPO_HONORARIO,
  type Lancamento,
} from "@/lib/financeiro";
import {
  parcelasParaEdicao,
  erroEdicaoFinanceira,
  type ClienteEdicaoFinanceira,
} from "@/lib/financeiro-edicao";
import { recebidoParcela } from "@/lib/financeiro";
import { Button, Field, inputCls } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Linha = { valor: string; vencimento: string };
export function LancamentoEditor({
  onClose,
  processoId = "",
  lancamento: registroInicial,
}: {
  onClose: () => void;
  processoId?: string;
  lancamento?: Lancamento;
}) {
  const lancamento = useRef(registroInicial).current;
  const qc = useQueryClient();
  const perfil = useProfile();
  const agora = useRelogioSP();
  const opcoes = useOpcoesProcesso();
  const processos = useProcessos();
  const chave = useRef(crypto.randomUUID());
  const [tipo, setTipo] = useState("honorarios");
  const [descricao, setDescricao] = useState(lancamento?.descricao ?? "");
  const [cliente, setCliente] = useState(lancamento?.cliente_id ?? "");
  const [processo, setProcesso] = useState(lancamento?.processo_id ?? processoId);
  const [responsavel, setResponsavel] = useState(
    lancamento ? (lancamento.responsavel_id ?? "") : (perfil.data?.profile?.id ?? ""),
  );
  const [tipoHonorario, setTipoHonorario] = useState("contratual");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(lancamento?.data_lancamento ?? agora.dia);
  const [primeiro, setPrimeiro] = useState(agora.dia);
  const [qtd, setQtd] = useState(1);
  const [parcelas, setParcelas] = useState<Linha[]>(
    () =>
      lancamento?.fin_parcelas.map((p) => ({
        valor: valorInput(p.valor_centavos),
        vencimento: p.vencimento,
      })) ?? [],
  );
  const [obs, setObs] = useState(lancamento?.observacoes ?? "");
  const [erro, setErro] = useState<string | null>(null);
  function distribuir(total: string, quantidade: number, base: string) {
    const cent = lerCentavos(total);
    setParcelas(
      cent === null
        ? []
        : gerarParcelas(cent, quantidade, base).map((p) => ({
            valor: valorInput(p.valor_centavos),
            vencimento: p.vencimento,
          })),
    );
  }
  const salvar = useMutation({
    mutationFn: async () => {
      if (lancamento) {
        const banco = supabase as unknown as ClienteEdicaoFinanceira;
        const { error } = await banco.rpc("fin_atualizar_lancamento", {
          p_operacao: chave.current,
          p_id: lancamento.id,
          p_versao: lancamento.updated_at,
          p_dados: {
            descricao: descricao.trim(),
            observacoes: obs,
            responsavel_id: responsavel || null,
            data_lancamento: data,
          },
          p_parcelas: parcelasParaEdicao(lancamento, parcelas),
        });
        if (error) throw error;
        return;
      }
      const origem = tipo.startsWith("terceiros") ? "terceiros" : tipo;
      const natureza = tipo === "despesa" || tipo === "terceiros_saida" ? "pagar" : "receber";
      const { error } = await supabase.rpc("fin_criar_lancamento", {
        p_id: chave.current,
        p_dados: {
          descricao: descricao.trim(),
          origem,
          natureza,
          tipo_honorario: tipo === "honorarios" ? tipoHonorario : null,
          cliente_id: cliente || null,
          processo_id: processo || null,
          responsavel_id: responsavel || null,
          valor_centavos: lerCentavos(valor),
          data_lancamento: data,
          observacoes: obs,
        },
        p_parcelas: parcelas.map((p) => ({
          valor_centavos: lerCentavos(p.valor),
          vencimento: p.vencimento,
        })),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["financeiro"] });
      toast.success(lancamento ? "Lançamento atualizado." : "Lançamento e parcelas cadastrados.");
      onClose();
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: ["financeiro"] });
      setErro(erroEdicaoFinanceira(e) ?? (e instanceof Error ? e.message : erroFinanceiro(e)));
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (salvar.isPending) return;
    setErro(null);
    if (!descricao.trim()) return setErro("Informe a descrição.");
    if (!dataValida(data)) return setErro("Informe uma data de lançamento válida.");
    if (lancamento) {
      try {
        parcelasParaEdicao(lancamento, parcelas);
      } catch (e) {
        return setErro(e instanceof Error ? e.message : "Confira as parcelas.");
      }
    }
    if (!lancamento) {
      const total = lerCentavos(valor);
      if (total === null) return setErro("Informe um valor positivo em reais. Ex.: 1.500,00.");
      if (tipo !== "despesa" && !cliente)
        return setErro("Selecione o cliente dos honorários ou dos valores de terceiros.");
      if (!dataValida(data)) return setErro("Informe uma data de lançamento válida.");
      if (parcelas.length !== qtd || !parcelas.length)
        return setErro("Confira a quantidade e os valores das parcelas.");
      if (parcelas.some((p) => lerCentavos(p.valor) === null || !dataValida(p.vencimento)))
        return setErro("Cada parcela precisa de valor positivo e vencimento válido.");
      if (parcelas.reduce((s, p) => s + (lerCentavos(p.valor) ?? 0), 0) !== total)
        return setErro("A soma das parcelas deve ser igual ao valor total.");
    }
    salvar.mutate();
  }
  const soma = parcelas.reduce((s, p) => s + (lerCentavos(p.valor) ?? 0), 0);
  return (
    <Dialog open onOpenChange={(o) => !o && !salvar.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {lancamento ? "Editar lançamento financeiro" : "Novo lançamento financeiro"}
          </DialogTitle>
          <DialogDescription>
            {lancamento
              ? "Atualize a descrição, a data do lançamento, os valores e os vencimentos. Os recebimentos e pagamentos já registrados permanecem no histórico."
              : "Cadastre o valor previsto. Recebimentos e pagamentos são registrados separadamente quando acontecerem."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <fieldset disabled={salvar.isPending} className="contents">
            {!lancamento && (
              <Field label="Tipo de lançamento" className="sm:col-span-2">
                <select className={inputCls} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  <option value="honorarios">Honorários a receber</option>
                  <option value="despesa">Despesa / conta a pagar</option>
                  <option value="terceiros_entrada">Valor de cliente a receber sob guarda</option>
                  <option value="terceiros_saida">Repasse de valor ao cliente</option>
                </select>
              </Field>
            )}
            <Field label="Descrição *" className="sm:col-span-2">
              <input
                required
                maxLength={250}
                className={inputCls}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />
            </Field>
            {!lancamento && (
              <>
                {tipo === "honorarios" && (
                  <Field label="Tipo de honorário">
                    <select
                      className={inputCls}
                      value={tipoHonorario}
                      onChange={(e) => setTipoHonorario(e.target.value)}
                    >
                      {Object.entries(TIPO_HONORARIO).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <Field label={tipo === "despesa" ? "Cliente (opcional)" : "Cliente *"}>
                  <select
                    required={tipo !== "despesa"}
                    className={inputCls}
                    value={cliente}
                    onChange={(e) => setCliente(e.target.value)}
                  >
                    <option value="">Selecione</option>
                    {opcoes.data?.clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Processo / área (opcional)">
                  <select
                    className={inputCls}
                    value={processo}
                    onChange={(e) => setProcesso(e.target.value)}
                  >
                    <option value="">Sem processo / sem área vinculada</option>
                    {processos.data
                      ?.filter((p) => podeEditarRegistro(p, perfil.data?.profile?.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.numero || p.titulo} · {p.area || "Sem área"}
                          {p.arquivado ? " (arquivado)" : ""}
                        </option>
                      ))}
                  </select>
                </Field>
              </>
            )}
            <Field label="Advogado responsável">
              <select
                className={inputCls}
                value={responsavel}
                onChange={(e) => setResponsavel(e.target.value)}
              >
                <option value="">Não definido</option>
                {opcoes.data?.pessoas
                  .filter((p) => p.ativo || p.id === responsavel)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome_completo || p.email}
                    </option>
                  ))}
              </select>
            </Field>
            {!lancamento && (
              <>
                <Field label="Valor total (R$) *">
                  <input
                    required
                    inputMode="decimal"
                    placeholder="1.500,00"
                    className={inputCls}
                    value={valor}
                    onChange={(e) => {
                      setValor(e.target.value);
                      distribuir(e.target.value, qtd, primeiro);
                    }}
                  />
                </Field>
                <Field label="Data do lançamento *">
                  <input
                    required
                    type="date"
                    className={inputCls}
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                  />
                </Field>
                <Field label="Quantidade de parcelas">
                  <input
                    type="number"
                    min={1}
                    max={60}
                    step={1}
                    className={inputCls}
                    value={qtd}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setQtd(n);
                      distribuir(valor, n, primeiro);
                    }}
                  />
                </Field>
                <Field label="Primeiro vencimento">
                  <input
                    type="date"
                    className={inputCls}
                    value={primeiro}
                    onChange={(e) => {
                      setPrimeiro(e.target.value);
                      distribuir(valor, qtd, e.target.value);
                    }}
                  />
                </Field>
                {!!parcelas.length && (
                  <fieldset className="space-y-2 rounded-md border border-border p-3 sm:col-span-2">
                    <legend className="px-1 text-sm font-medium">
                      Parcelas — você pode ajustar valores e datas
                    </legend>
                    <p className="text-xs text-muted-foreground">
                      Alterar total, quantidade ou primeiro vencimento gera novamente esta divisão
                      mensal.
                    </p>
                    {parcelas.map((p, i) => (
                      <div key={i} className="grid grid-cols-[2rem_1fr_1fr] items-center gap-2">
                        <span className="text-xs">
                          {i + 1}/{qtd}
                        </span>
                        <input
                          aria-label={`Valor da parcela ${i + 1}`}
                          inputMode="decimal"
                          className={inputCls}
                          value={p.valor}
                          onChange={(e) =>
                            setParcelas((old) =>
                              old.map((item, k) =>
                                k === i ? { ...item, valor: e.target.value } : item,
                              ),
                            )
                          }
                        />
                        <input
                          aria-label={`Vencimento da parcela ${i + 1}`}
                          type="date"
                          className={inputCls}
                          value={p.vencimento}
                          onChange={(e) =>
                            setParcelas((old) =>
                              old.map((item, k) =>
                                k === i ? { ...item, vencimento: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </div>
                    ))}
                    <p className="text-sm font-medium">Soma das parcelas: {moeda(soma)}</p>
                  </fieldset>
                )}
              </>
            )}
            {lancamento && (
              <>
                <Field label="Data do lançamento *">
                  <input
                    required
                    type="date"
                    className={inputCls}
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                  />
                </Field>
                <div className="rounded-md bg-muted p-3 text-sm">
                  <p>
                    Valor total atualizado: <strong>{moeda(soma)}</strong>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Ajuste os valores das parcelas abaixo para alterar o total do lançamento.
                  </p>
                </div>
                <fieldset className="min-w-0 space-y-4 rounded-md border border-border p-3 sm:col-span-2">
                  <legend className="px-1 text-sm font-medium">
                    Valores e vencimentos das parcelas
                  </legend>
                  <p className="text-xs text-muted-foreground">
                    Alterar o previsto não registra um pagamento. O saldo será recalculado
                    descontando somente os pagamentos efetivos. Aumentar uma parcela quitada gera
                    saldo adicional; parcelas canceladas ficam preservadas.
                  </p>
                  {parcelas.map((linha, i) => {
                    const p = lancamento.fin_parcelas[i]!;
                    const recebido = recebidoParcela(p);
                    const previsto = lerCentavos(linha.valor);
                    return (
                      <div key={p.id} className="space-y-2 rounded-md bg-muted/40 p-3">
                        <p className="text-sm font-medium">
                          Parcela {p.numero}/{lancamento.numero_parcelas}
                          {p.cancelado_em ? " · Cancelada" : ""}
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label={`Valor da parcela ${p.numero} (R$) *`}>
                            <input
                              required
                              disabled={!!p.cancelado_em}
                              inputMode="decimal"
                              className={inputCls}
                              value={linha.valor}
                              onChange={(e) =>
                                setParcelas((old) =>
                                  old.map((item, k) =>
                                    k === i ? { ...item, valor: e.target.value } : item,
                                  ),
                                )
                              }
                            />
                          </Field>
                          <Field label={`Vencimento da parcela ${p.numero} *`}>
                            <input
                              required
                              disabled={!!p.cancelado_em}
                              type="date"
                              className={inputCls}
                              value={linha.vencimento}
                              onChange={(e) =>
                                setParcelas((old) =>
                                  old.map((item, k) =>
                                    k === i ? { ...item, vencimento: e.target.value } : item,
                                  ),
                                )
                              }
                            />
                          </Field>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Já recebido/pago: {moeda(recebido)} · Saldo após alteração:{" "}
                          {previsto === null
                            ? "Confira o valor"
                            : moeda(p.cancelado_em ? 0 : Math.max(0, previsto - recebido))}
                        </p>
                      </div>
                    );
                  })}
                </fieldset>
              </>
            )}
            <Field label="Observações" className="sm:col-span-2">
              <textarea
                rows={3}
                maxLength={10000}
                className={inputCls}
                value={obs}
                onChange={(e) => setObs(e.target.value)}
              />
            </Field>
          </fieldset>
          {(processos.isError || opcoes.isError) && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              Não foi possível carregar clientes, processos ou responsáveis.{" "}
              <button
                type="button"
                className="underline"
                onClick={() => {
                  processos.refetch();
                  opcoes.refetch();
                }}
              >
                Tentar novamente
              </button>
            </p>
          )}
          {erro && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 p-3 text-sm text-destructive sm:col-span-2"
            >
              {erro}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="outline" disabled={salvar.isPending} onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={
                salvar.isPending ||
                !opcoes.data ||
                opcoes.isError ||
                processos.isPending ||
                processos.isError
              }
            >
              {salvar.isPending ? "Salvando…" : "Salvar lançamento"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
