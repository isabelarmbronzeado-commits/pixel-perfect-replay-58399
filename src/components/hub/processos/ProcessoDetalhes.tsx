import { useProfile } from "@/hooks/use-profile";
import { bancoPrivado, podeEditarProcesso, podeEditarRegistro } from "@/lib/acesso-privado";
import { StatusBadge } from "@/components/hub/StatusBadge";
import { AgendaWorkspace } from "@/components/hub/agenda/AgendaWorkspace";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { STATUS, type Processo } from "@/lib/processos";
import { formatarData, formatarBRL } from "@/lib/documento";
import { Button, Field, inputCls } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { FinanceiroWorkspace } from "@/components/hub/financeiro/FinanceiroWorkspace";
import { PrazosWorkspace } from "@/components/hub/prazos/PrazosWorkspace";
import { ProcessoDocumentos } from "./ProcessoDocumentos";

export function ProcessoDetalhes({
  processo: p,
  onClose,
  onEdit,
}: {
  processo: Processo;
  onClose: () => void;
  onEdit: () => void;
}) {
  const perfil = useProfile();
  const usuario = perfil.data?.profile?.id;
  const dono = podeEditarRegistro(p, usuario);
  const readOnly = !dono;
  const podeEditar = podeEditarProcesso(p, usuario);
  const [aba, setAba] = useState("resumo");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{p.titulo}</DialogTitle>
          <DialogDescription>
            {p.numero || "Sem número informado"} ·{" "}
            <StatusBadge status={p.status}>{STATUS[p.status]}</StatusBadge>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Seções do processo">
          {["resumo", "histórico", "documentos", "prazos", "compromissos", "financeiro"].map(
            (a) => (
              <Button
                key={a}
                variant={aba === a ? "primary" : "outline"}
                aria-pressed={aba === a}
                onClick={() => setAba(a)}
                className="capitalize"
              >
                {a}
              </Button>
            ),
          )}
        </div>
        {aba === "resumo" ? (
          <>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                [
                  "Clientes",
                  p.processo_clientes
                    .map((v) => v.clientes?.nome)
                    .filter(Boolean)
                    .join(", "),
                ],
                ["Parte contrária", p.parte_contraria],
                ["Área", p.area],
                ["Tribunal / comarca", p.tribunal],
                ["Vara", p.vara],
                ["Responsável", p.profiles?.nome_completo || p.profiles?.email],
                ["Distribuição", formatarData(p.data_distribuicao)],
                ["Valor da causa", formatarBRL(p.valor_causa)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-medium text-primary">{label}</dt>
                  <dd className="break-words text-muted-foreground">{value || "Não informado"}</dd>
                </div>
              ))}
            </dl>
            <div className="rounded-md bg-muted p-3 text-sm">
              <p className="font-medium">Objeto / resumo / observações</p>
              <p className="mt-1 whitespace-pre-wrap break-words">
                {p.observacoes || "Nenhuma observação registrada."}
              </p>
            </div>
            <div>
              {!podeEditar ? (
                <p className="text-sm text-muted-foreground">
                  Compartilhado para consulta. Somente o proprietário pode editar.
                </p>
              ) : (
                <Button onClick={onEdit}>
                  {dono ? "Editar processo / compartilhamento" : "Editar processo"}
                </Button>
              )}
            </div>
          </>
        ) : aba === "histórico" ? (
          <Historico processoId={p.id} readOnly={!podeEditar} />
        ) : aba === "documentos" ? (
          <ProcessoDocumentos processoId={p.id} donoId={p.proprietario_id} readOnly={!podeEditar} />
        ) : aba === "prazos" ? (
          <PrazosWorkspace processoId={p.id} readOnly={readOnly} />
        ) : aba === "compromissos" ? (
          <AgendaWorkspace processoId={p.id} readOnly={readOnly} />
        ) : aba === "financeiro" ? (
          <FinanceiroWorkspace processoId={p.id} readOnly={readOnly} />
        ) : (
          <p className="rounded-md bg-muted p-4 text-sm">
            Este módulo ainda está em construção. Nenhum registro de {aba} é consultado ou criado
            nesta versão.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
function Historico({ processoId, readOnly = false }: { processoId: string; readOnly?: boolean }) {
  const qc = useQueryClient();
  const [descricao, setDescricao] = useState("");
  const [data, setData] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()),
  );
  const q = useQuery({
    queryKey: ["historico", processoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processo_historico")
        .select("*")
        .eq("processo_id", processoId)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const autores = useQuery({
    queryKey: ["autores-historico"],
    queryFn: async () => {
      const { data, error } = await bancoPrivado(supabase).rpc("hub_equipe");
      if (error) throw error;
      return data;
    },
  });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("processo_historico")
        .insert({ processo_id: processoId, data, descricao: descricao.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      setDescricao("");
      qc.invalidateQueries({ queryKey: ["historico", processoId] });
      toast.success("Movimentação registrada.");
    },
    onError: () => toast.error("Não foi possível registrar a movimentação."),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (descricao.trim() && data && !add.isPending) add.mutate();
  }
  return (
    <div className="space-y-4">
      {!readOnly && (
        <form onSubmit={submit} className="space-y-3">
          <Field label="Data">
            <input
              required
              type="date"
              className={inputCls}
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </Field>
          <Field label="Descrição da movimentação">
            <textarea
              required
              maxLength={10000}
              className={inputCls}
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={add.isPending || !descricao.trim()}>
            {add.isPending ? "Registrando…" : "Registrar movimentação"}
          </Button>
        </form>
      )}
      {q.isPending ? (
        <p>Carregando histórico…</p>
      ) : q.isError ? (
        <p role="alert">
          Erro ao carregar o histórico.{" "}
          <button className="underline" onClick={() => q.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : !q.data.length ? (
        <p className="text-sm text-muted-foreground">Nenhuma movimentação registrada.</p>
      ) : (
        <ul className="divide-y divide-border">
          {q.data.map((h) => {
            const autor = autores.data?.find((a) => a.id === h.autor_id);
            return (
              <li key={h.id} className="space-y-1 py-3 text-sm">
                <p className="font-medium">
                  {formatarData(h.data)} · {autor?.nome_completo || "Autor não disponível"}
                </p>
                <p className="whitespace-pre-wrap break-words">{h.descricao}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
