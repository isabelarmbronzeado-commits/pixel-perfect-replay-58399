import { podeEditarRegistro } from "@/lib/acesso-privado";
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useProcessos, useOpcoesProcesso } from "@/hooks/use-processos";
import { useProfile } from "@/hooks/use-profile";
import {
  erroPrazos,
  formPrazo,
  validarPrazo,
  STATUS_PRAZO,
  PRIORIDADE,
  type Prazo,
  type FormPrazo,
} from "@/lib/prazos";
import { Button, Field, inputCls } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function PrazoEditor({
  prazo,
  processoId = "",
  onClose,
}: {
  prazo: Prazo | null;
  processoId?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const perfil = useProfile();
  const processos = useProcessos();
  const opcoes = useOpcoesProcesso();
  const [v, setV] = useState<FormPrazo>(() => ({
    ...formPrazo(prazo ?? undefined, processoId),
    responsavel_id: prazo ? (prazo.responsavel_id ?? "") : (perfil.data?.profile?.id ?? ""),
  }));
  const [erro, setErro] = useState<string | null>(null);
  const salvar = useMutation({
    mutationFn: async () => {
      const row = {
        ...v,
        titulo: v.titulo.trim(),
        descricao: v.descricao.trim() || null,
        processo_id: v.processo_id || null,
        responsavel_id: v.responsavel_id || null,
        hora_vencimento: v.hora_vencimento || null,
      };
      const { data, error } = prazo
        ? await supabase.from("prazos").update(row).eq("id", prazo.id).select("id").single()
        : await supabase.from("prazos").insert(row).select("id").single();
      if (error || !data) throw error ?? new Error("Registro indisponível");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["prazos"] });
      toast.success(prazo ? "Prazo ou tarefa atualizado." : "Prazo ou tarefa cadastrado.");
      onClose();
    },
    onError: (e) => setErro(erroPrazos(e)),
  });
  const set = (key: keyof FormPrazo, value: string | number) =>
    setV((old) => ({ ...old, [key]: value }));
  function submit(e: FormEvent) {
    e.preventDefault();
    if (salvar.isPending) return;
    const mensagem = validarPrazo(v);
    setErro(mensagem);
    if (mensagem) return;
    if (
      v.status === "cancelado" &&
      prazo?.status !== "cancelado" &&
      !window.confirm(
        "Cancelar este registro? Ele deixará de contar como pendência e poderá ser reaberto depois.",
      )
    )
      return;
    salvar.mutate();
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !salvar.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{prazo ? "Editar prazo ou tarefa" : "Novo prazo ou tarefa"}</DialogTitle>
          <DialogDescription>
            Informe a data final já conferida. Todos os horários usam America/Sao_Paulo. Não há
            cálculo jurídico automático.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <fieldset className="contents" disabled={salvar.isPending}>
            <Field label="Tipo">
              <select
                className={inputCls}
                value={v.tipo}
                onChange={(e) => set("tipo", e.target.value)}
              >
                <option value="prazo">Prazo processual</option>
                <option value="tarefa">Tarefa interna</option>
              </select>
            </Field>
            <Field label="Status">
              <select
                className={inputCls}
                value={v.status}
                onChange={(e) => set("status", e.target.value)}
              >
                {Object.entries(STATUS_PRAZO).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Título *" className="sm:col-span-2">
              <input
                required
                maxLength={250}
                className={inputCls}
                value={v.titulo}
                onChange={(e) => set("titulo", e.target.value)}
                placeholder="Ex.: Apresentar contestação"
              />
            </Field>
            <Field
              label={v.tipo === "prazo" ? "Processo *" : "Processo (opcional)"}
              className="sm:col-span-2"
            >
              <select
                required={v.tipo === "prazo"}
                className={inputCls}
                value={v.processo_id}
                onChange={(e) => set("processo_id", e.target.value)}
              >
                <option value="">
                  {processos.isPending ? "Carregando processos…" : "Selecione um processo"}
                </option>
                {processos.data
                  ?.filter((p) => podeEditarRegistro(p, perfil.data?.profile?.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.numero ? `${p.numero} · ` : ""}
                      {p.titulo}
                      {p.arquivado ? " (arquivado)" : ""}
                    </option>
                  ))}
              </select>
            </Field>
            {processos.isError && (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                Não foi possível carregar os processos.{" "}
                <button type="button" className="underline" onClick={() => processos.refetch()}>
                  Tentar novamente
                </button>
              </p>
            )}
            {processos.isSuccess && !processos.data.length && v.tipo === "prazo" && (
              <p className="text-sm text-muted-foreground sm:col-span-2">
                Cadastre um processo antes de registrar um prazo processual. Tarefas internas podem
                ser cadastradas sem processo.
              </p>
            )}
            <Field label="Data final *">
              <input
                required
                type="date"
                className={inputCls}
                value={v.data_vencimento}
                onChange={(e) => set("data_vencimento", e.target.value)}
              />
            </Field>
            <Field label="Horário limite (opcional)">
              <input
                type="time"
                step={60}
                className={inputCls}
                value={v.hora_vencimento}
                onChange={(e) => set("hora_vencimento", e.target.value)}
              />
            </Field>
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Sem horário informado, o controle considera o dia inteiro. Preencha o horário quando
              houver um limite específico.
            </p>
            <Field label="Prioridade">
              <select
                className={inputCls}
                value={v.prioridade}
                onChange={(e) => set("prioridade", e.target.value)}
              >
                {Object.entries(PRIORIDADE).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Responsável">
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
            {opcoes.isError && (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                Erro ao carregar responsáveis.{" "}
                <button type="button" className="underline" onClick={() => opcoes.refetch()}>
                  Tentar novamente
                </button>
              </p>
            )}
            <Field label="Lembrete no aplicativo">
              <select
                className={inputCls}
                value={v.lembrete_dias}
                onChange={(e) => set("lembrete_dias", Number(e.target.value))}
              >
                {[0, 1, 3, 7].map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? "No dia" : `${n} dia(s) antes`}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Descrição / observações" className="sm:col-span-2">
              <textarea
                maxLength={10000}
                rows={3}
                className={inputCls}
                value={v.descricao}
                onChange={(e) => set("descricao", e.target.value)}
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
            <Button variant="outline" disabled={salvar.isPending} onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={
                salvar.isPending ||
                processos.isPending ||
                processos.isError ||
                !opcoes.data ||
                opcoes.isError
              }
            >
              {salvar.isPending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
