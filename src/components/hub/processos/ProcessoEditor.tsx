import { bancoPrivado } from "@/lib/acesso-privado";
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useOpcoesProcesso } from "@/hooks/use-processos";
import { usePrazos } from "@/hooks/use-prazos";
import { prazoAberto } from "@/lib/prazos";
import { useProfile } from "@/hooks/use-profile";
import {
  STATUS,
  formularioProcesso,
  brlParaNumero,
  numeroParaBRL,
  validarProcesso,
  erroSalvarProcesso,
  type Processo,
  type FormProcesso,
} from "@/lib/processos";
import { Button, Field, inputCls } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export function ProcessoEditor({
  processo,
  onClose,
  onSaved,
}: {
  processo: Processo | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const qc = useQueryClient();
  const prazos = usePrazos();
  const { data: perfil } = useProfile();
  const [v, setV] = useState<FormProcesso>(() => {
    const inicial = formularioProcesso(processo ?? undefined);
    if (!processo) inicial.responsavel_id = perfil?.profile?.id ?? "";
    return inicial;
  });
  const [compartilhados, setCompartilhados] = useState<string[]>(processo?.participantes ?? []);
  const [erro, setErro] = useState<string | null>(null);
  const opcoes = useOpcoesProcesso();
  const salvar = useMutation({
    mutationFn: async () => {
      const { clientes, ...resto } = v;
      const n = brlParaNumero(resto.valor_causa);
      const campos = { ...resto, valor_causa: n === null ? "" : n.toFixed(2) };
      const { data, error } = await bancoPrivado(supabase).rpc("salvar_processo_compartilhado", {
        // SQL uses NULL to create a process; generated RPC types omit nullability.
        p_id: (processo?.id ?? null) as unknown as string,
        p_dados: campos,
        p_clientes: clientes,
        p_participantes: compartilhados,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async (id) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["processos"] }),
        qc.invalidateQueries({ queryKey: ["clientes"] }),
        qc.invalidateQueries({ queryKey: ["prazos"] }),
        qc.invalidateQueries({ queryKey: ["financeiro"] }),
      ]);
      toast.success(processo ? "Processo atualizado." : "Processo cadastrado.");
      onSaved(id);
    },
    onError: (e) => setErro(erroSalvarProcesso(e)),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (salvar.isPending) return;
    const mensagem = validarProcesso(v);
    setErro(mensagem);
    if (mensagem) return;
    if (
      (v.status === "concluido" || v.status === "encerrado") &&
      processo?.status !== v.status &&
      !window.confirm(
        "Este processo será movido para Arquivados, preservando os clientes e o histórico. Os prazos pendentes serão preservados e continuarão visíveis no controle de prazos. Saldos financeiros também serão preservados. Continuar?",
      )
    )
      return;
    salvar.mutate();
  }
  const set = (key: keyof FormProcesso, value: string) => setV((old) => ({ ...old, [key]: value }));
  const fechar = () => {
    if (!salvar.isPending) onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && fechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{processo ? "Editar processo" : "Novo processo"}</DialogTitle>
          <DialogDescription>
            Campos com * são obrigatórios. Acompanhamento e movimentações manuais.
          </DialogDescription>
        </DialogHeader>
        {processo &&
          prazos.data &&
          prazos.data.some((p) => p.processo_id === processo.id && prazoAberto(p)) && (
            <p className="rounded-md bg-muted p-3 text-sm">
              Este processo possui prazos ou tarefas pendentes. Arquivá-lo não conclui essas
              pendências.
            </p>
          )}
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <fieldset disabled={salvar.isPending} className="contents">
            <Field label="Título / identificação interna *" className="sm:col-span-2">
              <input
                required
                maxLength={250}
                className={inputCls}
                value={v.titulo}
                onChange={(e) => set("titulo", e.target.value)}
              />
            </Field>
            <Field label="Número do processo">
              <input
                maxLength={80}
                className={inputCls}
                value={v.numero}
                onChange={(e) => set("numero", e.target.value)}
                placeholder="Opcional para casos ainda sem distribuição"
              />
            </Field>
            <Field label="Área do Direito">
              <input
                maxLength={100}
                className={inputCls}
                value={v.area}
                onChange={(e) => set("area", e.target.value)}
                placeholder="Ex.: Criminal, Família, Trabalhista"
              />
            </Field>
            <fieldset className="rounded-md border border-border p-3 sm:col-span-2">
              <legend className="px-1 text-sm font-medium">Clientes vinculados *</legend>
              {opcoes.isPending ? (
                <p>Carregando clientes…</p>
              ) : opcoes.isError ? (
                <p role="alert">
                  Não foi possível carregar os clientes.{" "}
                  <button type="button" className="underline" onClick={() => opcoes.refetch()}>
                    Tentar novamente
                  </button>
                </p>
              ) : !opcoes.data?.clientes.length ? (
                <p className="text-sm text-muted-foreground">
                  Cadastre primeiro um cliente no módulo Clientes e volte para vincular.
                </p>
              ) : (
                <div className="max-h-44 space-y-2 overflow-y-auto">
                  {opcoes.data.clientes.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={v.clientes.includes(c.id)}
                        onChange={(e) =>
                          setV((old) => ({
                            ...old,
                            clientes: e.target.checked
                              ? [...old.clientes, c.id]
                              : old.clientes.filter((id) => id !== c.id),
                          }))
                        }
                      />
                      {c.nome}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            {(!processo || processo.proprietario_id === perfil?.profile?.id) && (
            <fieldset className="rounded-md border border-border p-3 sm:col-span-2">
              <legend className="px-1 text-sm font-medium">Compartilhar com</legend>
              <p className="mb-2 text-xs text-muted-foreground">
                Os participantes poderão consultar este processo e seus documentos, prazos,
                financeiro e compromissos, e também editar os dados, andamentos e documentos. A pasta
                geral do cliente permanece privada. Somente você altera o compartilhamento e exclui.
              </p>
              {opcoes.data?.pessoas
                .filter((p) => p.ativo && p.id !== perfil?.profile?.id)
                .map((p) => (
                  <label key={p.id} className="my-2 flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={compartilhados.includes(p.id)}
                      onChange={(e) =>
                        setCompartilhados((v) =>
                          e.target.checked ? [...v, p.id] : v.filter((id) => id !== p.id),
                        )
                      }
                    />
                    {p.nome_completo || "Perfil sem nome"}
                  </label>
                ))}
              {opcoes.data?.pessoas.filter((p) => p.ativo && p.id !== perfil?.profile?.id)
                .length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Nenhum outro perfil ativo. Crie as contas pelo painel de autenticação após
                  instalar as permissões.
                </p>
              )}
            </fieldset>
            )}
            <Field label="Parte contrária">
              <input
                maxLength={250}
                className={inputCls}
                value={v.parte_contraria}
                onChange={(e) => set("parte_contraria", e.target.value)}
              />
            </Field>
            <Field label="Advogado responsável">
              <select
                className={inputCls}
                value={v.responsavel_id}
                onChange={(e) => set("responsavel_id", e.target.value)}
              >
                <option value="">Sem responsável definido</option>
                {opcoes.data?.pessoas
                  .filter((p) => p.ativo || p.id === v.responsavel_id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome_completo || p.email}
                      {!p.ativo ? " (inativo)" : ""}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Tribunal / comarca">
              <input
                maxLength={200}
                className={inputCls}
                value={v.tribunal}
                onChange={(e) => set("tribunal", e.target.value)}
              />
            </Field>
            <Field label="Vara">
              <input
                maxLength={200}
                className={inputCls}
                value={v.vara}
                onChange={(e) => set("vara", e.target.value)}
              />
            </Field>
            <Field label="Status">
              <select
                className={inputCls}
                value={v.status}
                onChange={(e) => set("status", e.target.value)}
              >
                {Object.entries(STATUS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Data de distribuição">
              <input
                type="date"
                className={inputCls}
                value={v.data_distribuicao}
                onChange={(e) => set("data_distribuicao", e.target.value)}
              />
            </Field>
            <Field label="Valor da causa (R$)">
              <input
                inputMode="decimal"
                placeholder="100.000,00"
                className={inputCls}
                value={v.valor_causa}
                onChange={(e) => set("valor_causa", e.target.value.replace(/[^\d.,]/g, ""))}
                onBlur={() => {
                  const n = brlParaNumero(v.valor_causa);
                  if (n !== null) set("valor_causa", numeroParaBRL(n));
                }}
              />
            </Field>
            <Field label="Objeto / resumo / observações" className="sm:col-span-2">
              <textarea
                maxLength={20000}
                rows={4}
                className={inputCls}
                value={v.observacoes}
                onChange={(e) => set("observacoes", e.target.value)}
              />
            </Field>
          </fieldset>
          {erro && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 p-3 text-sm text-destructive sm:col-span-2"
            >
              {erro}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="outline" onClick={fechar} disabled={salvar.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvar.isPending || !opcoes.data || opcoes.isError}>
              {salvar.isPending ? "Salvando…" : "Salvar processo"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
