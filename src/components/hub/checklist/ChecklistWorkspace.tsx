import { useState, type FormEvent, type KeyboardEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, ClipboardCheck, Flag, Plus, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Empty, PageHeader, Panel } from "@/components/hub/kit";
import { Button, inputCls } from "@/components/hub/forms";
import { ConfirmarExclusao } from "@/components/hub/ConfirmarExclusao";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ANOTACAO_MAX,
  ordenarChecklist,
  TITULO_MAX,
  tituloValido,
  type ItemChecklist,
} from "@/lib/checklist";

const CHAVE = ["checklist"] as const;
type Mudanca = Partial<Pick<ItemChecklist, "titulo" | "urgente" | "anotacao" | "concluido">>;

export function ChecklistWorkspace() {
  const qc = useQueryClient();
  const [novo, setNovo] = useState("");
  const [novoUrgente, setNovoUrgente] = useState(false);

  const q = useQuery({
    queryKey: CHAVE,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("checklist_itens")
        .select("id,titulo,urgente,anotacao,concluido,concluido_em,created_at")
        .order("created_at")
        .limit(1000);
      if (error) throw error;
      return data as ItemChecklist[];
    },
  });

  const criar = useMutation({
    mutationFn: async (v: { titulo: string; urgente: boolean }) => {
      const { error } = await supabase.from("checklist_itens").insert(v).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => {
      setNovo("");
      setNovoUrgente(false);
      qc.invalidateQueries({ queryKey: CHAVE });
    },
    onError: () => toast.error("Não foi possível adicionar a tarefa. Tente novamente."),
  });

  const atualizar = useMutation({
    mutationFn: async ({ id, mudanca }: { id: string; mudanca: Mudanca }) => {
      const { error } = await supabase
        .from("checklist_itens")
        .update(mudanca)
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
    },
    onMutate: async ({ id, mudanca }) => {
      await qc.cancelQueries({ queryKey: CHAVE });
      const antes = qc.getQueryData<ItemChecklist[]>(CHAVE);
      qc.setQueryData<ItemChecklist[]>(CHAVE, (l) =>
        l?.map((i) =>
          i.id === id
            ? {
                ...i,
                ...mudanca,
                ...("concluido" in mudanca
                  ? { concluido_em: mudanca.concluido ? new Date().toISOString() : null }
                  : {}),
              }
            : i,
        ),
      );
      return { antes };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) qc.setQueryData(CHAVE, ctx.antes);
      toast.error("Não foi possível salvar a alteração. Tente novamente.");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  });

  async function excluir(id: string) {
    const { data, error } = await supabase.from("checklist_itens").delete().eq("id", id).select("id");
    if (error || !data?.length) {
      toast.error("Não foi possível excluir a tarefa.");
      throw error ?? new Error("não excluída");
    }
    qc.invalidateQueries({ queryKey: CHAVE });
  }

  function adicionar(e: FormEvent) {
    e.preventDefault();
    const titulo = tituloValido(novo);
    if (!titulo) {
      toast.error(`Digite um nome de até ${TITULO_MAX} caracteres.`);
      return;
    }
    criar.mutate({ titulo, urgente: novoUrgente });
  }

  const itens = ordenarChecklist(q.data ?? []);
  const pendentes = itens.filter((i) => !i.concluido);
  const feitas = itens.filter((i) => i.concluido);
  const atualizarItem = (id: string, mudanca: Mudanca) => atualizar.mutate({ id, mudanca });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Meu checklist"
        subtitle="Suas tarefas do dia a dia. Só você vê esta lista."
      />
      <Panel title={q.data ? `Pendentes (${pendentes.length})` : "Pendentes"}>
        <form onSubmit={adicionar} className="mb-5 flex flex-wrap items-center gap-2">
          <input
            aria-label="Nova tarefa"
            placeholder="Nova tarefa… (Enter para adicionar)"
            maxLength={TITULO_MAX}
            className={`${inputCls} min-w-0 flex-1`}
            value={novo}
            onChange={(e) => setNovo(e.target.value)}
          />
          <UrgenteToggle ativo={novoUrgente} onClick={() => setNovoUrgente((u) => !u)} />
          <Button type="submit" disabled={criar.isPending || !novo.trim()}>
            <Plus className="h-4 w-4" />
            Adicionar
          </Button>
        </form>
        {q.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando…
          </p>
        ) : q.isError ? (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>Não foi possível carregar o checklist.</p>
            <Button variant="outline" onClick={() => q.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : pendentes.length === 0 ? (
          <Empty
            icon={ClipboardCheck}
            title={feitas.length ? "Tudo feito por aqui" : "Nenhuma tarefa ainda"}
            text="Escreva uma tarefa acima e aperte Enter."
          />
        ) : (
          <ul className="divide-y divide-border">
            {pendentes.map((i) => (
              <Linha key={i.id} item={i} onChange={atualizarItem} onDelete={excluir} />
            ))}
          </ul>
        )}
      </Panel>
      {feitas.length > 0 && (
        <Panel title={`Concluídas (${feitas.length})`}>
          <ul className="divide-y divide-border">
            {feitas.map((i) => (
              <Linha key={i.id} item={i} onChange={atualizarItem} onDelete={excluir} />
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function UrgenteToggle({ ativo, onClick }: { ativo: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      title={ativo ? "Marcada como urgente" : "Marcar como urgente"}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
        ativo
          ? "border-destructive/50 bg-destructive/10 text-destructive"
          : "border-input text-muted-foreground hover:bg-muted"
      }`}
    >
      <Flag className={`h-3.5 w-3.5 ${ativo ? "fill-current" : ""}`} />
      {ativo ? "Urgente" : "Não urgente"}
    </button>
  );
}

function Linha({
  item,
  onChange,
  onDelete,
}: {
  item: ItemChecklist;
  onChange: (id: string, m: Mudanca) => void;
  onDelete: (id: string) => Promise<unknown>;
}) {
  const [editando, setEditando] = useState(false);
  const [titulo, setTitulo] = useState(item.titulo);
  const [aberto, setAberto] = useState(false);
  const [nota, setNota] = useState(item.anotacao ?? "");

  function salvarTitulo() {
    const t = tituloValido(titulo);
    setEditando(false);
    if (!t) {
      setTitulo(item.titulo);
      toast.error("O nome não pode ficar vazio.");
      return;
    }
    if (t !== item.titulo) onChange(item.id, { titulo: t });
  }
  function teclaTitulo(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") e.currentTarget.blur();
    if (e.key === "Escape") {
      setTitulo(item.titulo);
      setEditando(false);
    }
  }
  const notaMudou = nota.trim() !== (item.anotacao ?? "");

  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <Checkbox
          className="mt-1"
          checked={item.concluido}
          aria-label={item.concluido ? `Reabrir ${item.titulo}` : `Concluir ${item.titulo}`}
          onCheckedChange={(v) => onChange(item.id, { concluido: v === true })}
        />
        <div className="min-w-0 flex-1">
          {editando ? (
            <input
              autoFocus
              aria-label="Nome da tarefa"
              maxLength={TITULO_MAX}
              className={inputCls}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              onBlur={salvarTitulo}
              onKeyDown={teclaTitulo}
            />
          ) : (
            <button
              type="button"
              title="Clique para editar o nome"
              aria-label={`Editar nome: ${item.titulo}`}
              onClick={() => {
                setTitulo(item.titulo);
                setEditando(true);
              }}
              className={`w-full cursor-text break-words rounded px-1 text-left text-sm hover:bg-muted ${
                item.concluido ? "text-muted-foreground line-through" : "text-foreground"
              }`}
            >
              {item.titulo}
            </button>
          )}
          {!aberto && item.anotacao && (
            <p className="mt-0.5 truncate px-1 text-xs text-muted-foreground">{item.anotacao}</p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          <UrgenteToggle
            ativo={item.urgente}
            onClick={() => onChange(item.id, { urgente: !item.urgente })}
          />
          <button
            type="button"
            aria-expanded={aberto}
            onClick={() => setAberto((a) => !a)}
            className="inline-flex items-center gap-1 rounded-md border border-input px-2.5 py-1.5 text-xs text-foreground hover:bg-muted"
          >
            {item.anotacao ? <StickyNote className="h-3.5 w-3.5 text-copper" /> : null}
            {aberto ? "Ver menos" : "Ver mais"}
            {aberto ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <ConfirmarExclusao
            rotulo={`Excluir ${item.titulo}`}
            titulo="Excluir tarefa?"
            texto={`"${item.titulo}" e a anotação dela serão apagadas do seu checklist.`}
            onConfirm={() => onDelete(item.id)}
          />
        </div>
      </div>
      {aberto && (
        <div className="ml-7 mt-3 space-y-2">
          <textarea
            aria-label={`Anotação de ${item.titulo}`}
            rows={4}
            maxLength={ANOTACAO_MAX}
            placeholder="Do que se trata esta tarefa? Detalhes, contatos, próximos passos…"
            className={inputCls}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            {notaMudou && (
              <Button variant="outline" onClick={() => setNota(item.anotacao ?? "")}>
                Descartar
              </Button>
            )}
            <Button
              disabled={!notaMudou}
              onClick={() => onChange(item.id, { anotacao: nota.trim() || null })}
            >
              Salvar anotação
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
