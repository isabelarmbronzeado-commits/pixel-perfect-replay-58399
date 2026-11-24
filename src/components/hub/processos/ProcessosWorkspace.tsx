import { useProfile } from "@/hooks/use-profile";
import { podeEditarProcesso, podeEditarRegistro } from "@/lib/acesso-privado";
import { StatusBadge } from "@/components/hub/StatusBadge";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArchiveRestore, Eye, Pencil, Plus, Scale } from "lucide-react";
import { toast } from "sonner";
import { usePrazos } from "@/hooks/use-prazos";
import { prazoAberto, ordenarPrazos } from "@/lib/prazos";
import { formatarData } from "@/lib/documento";
import { useProcessos } from "@/hooks/use-processos";
import { supabase } from "@/integrations/supabase/client";
import {
  estaArquivado,
  filtrarProcessos,
  filtrosVazios,
  STATUS,
  type Processo,
} from "@/lib/processos";
import { PageHeader, Panel, Empty } from "@/components/hub/kit";
import { Button, inputCls } from "@/components/hub/forms";
import { ProcessoEditor } from "./ProcessoEditor";
import { ProcessoDetalhes } from "./ProcessoDetalhes";
import { ConfirmarExclusao } from "@/components/hub/ConfirmarExclusao";
import { excluirRegistro } from "@/lib/exclusao";

export function ProcessosWorkspace({
  arquivados = false,
  dashboard = false,
  initialId,
}: {
  arquivados?: boolean;
  dashboard?: boolean;
  initialId?: string | undefined;
}) {
  const perfil = useProfile();
  const qc = useQueryClient();
  const q = useProcessos();
  const prazos = usePrazos();
  const [f, setF] = useState(filtrosVazios);
  const [editor, setEditor] = useState<{ processo: Processo | null } | null>(null);
  const [aberto, setAberto] = useState<string | null>(initialId ?? null);
  useEffect(() => {
    setAberto(initialId ?? null);
  }, [initialId]);
  const detalhes = q.data?.find((p) => p.id === aberto);
  const registros = q.data ?? [];
  const proximosPrazos = new Map<string, NonNullable<typeof prazos.data>[number]>();
  for (const prazo of (prazos.data ?? [])
    .filter((p) => p.tipo === "prazo" && prazoAberto(p))
    .sort(ordenarPrazos)) {
    if (prazo.processo_id && !proximosPrazos.has(prazo.processo_id))
      proximosPrazos.set(prazo.processo_id, prazo);
  }
  const lista = filtrarProcessos(registros, f, arquivados);
  const reabrir = useMutation({
    mutationFn: async (p: Processo) => {
      const { data, error } = await supabase
        .from("processos")
        .update({ status: "em_andamento", arquivado: false })
        .eq("id", p.id)
        .select("id")
        .single();
      if (error || !data) throw error ?? new Error("Registro indisponível");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["processos"] });
      qc.invalidateQueries({ queryKey: ["clientes"] });
      qc.invalidateQueries({ queryKey: ["agenda"] });
      toast.success("Processo reaberto. Ele está na lista de processos ativos.");
    },
    onError: () => toast.error("Não foi possível reabrir. Confira sua conexão e permissões."),
  });
  async function excluir(p: Processo) {
    try {
      await excluirRegistro(supabase, "processos", p.id);
    } catch (e) {
      toast.error((e as Error).message);
      throw e;
    }
    if (aberto === p.id) setAberto(null);
    toast.success("Processo excluído.");
    qc.invalidateQueries({ queryKey: ["processos"] });
    qc.invalidateQueries({ queryKey: ["clientes"] });
  }
  const areas = Array.from(
    new Set(registros.map((p) => p.area).filter((a): a is string => !!a)),
  ).sort();
  const pessoas = new Map(
    registros
      .filter((p) => p.responsavel_id)
      .map((p) => [
        p.responsavel_id!,
        p.profiles?.nome_completo || p.profiles?.email || "Responsável sem nome",
      ]),
  );
  const clientes = new Map(
    registros.flatMap((p) =>
      p.processo_clientes.map(
        (c) => [c.cliente_id, c.clientes?.nome ?? "Cliente sem nome"] as const,
      ),
    ),
  );
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {!dashboard && (
        <PageHeader
          title={arquivados ? "Arquivados" : "Processos"}
          subtitle={
            arquivados
              ? "Processos concluídos ou encerrados, com todos os vínculos preservados."
              : "Cadastre e acompanhe os processos do escritório."
          }
          actions={
            !arquivados && (
              <Button onClick={() => setEditor({ processo: null })}>
                <Plus className="h-4 w-4" />
                Novo processo
              </Button>
            )
          }
        />
      )}
      <Panel
        title={dashboard ? "Processos ativos" : `Registros${q.data ? ` (${lista.length})` : ""}`}
        action={
          dashboard && (
            <Button onClick={() => setEditor({ processo: null })}>
              <Plus className="h-4 w-4" />
              Novo processo
            </Button>
          )
        }
      >
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <input
            aria-label="Buscar processo"
            placeholder="Número, título, cliente…"
            className={inputCls}
            value={f.busca}
            onChange={(e) => setF({ ...f, busca: e.target.value })}
          />
          <select
            aria-label="Filtrar por cliente"
            className={inputCls}
            value={f.cliente}
            onChange={(e) => setF({ ...f, cliente: e.target.value })}
          >
            <option value="">Clientes: todos</option>
            {[...clientes]
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([id, nome]) => (
                <option key={id} value={id}>
                  {nome}
                </option>
              ))}
          </select>
          <select
            aria-label="Filtrar por responsável"
            className={inputCls}
            value={f.responsavel}
            onChange={(e) => setF({ ...f, responsavel: e.target.value })}
          >
            <option value="">Responsáveis: todos</option>
            {[...pessoas].map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por área"
            className={inputCls}
            value={f.area}
            onChange={(e) => setF({ ...f, area: e.target.value })}
          >
            <option value="">Áreas: todas</option>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <select
            aria-label="Filtrar por status"
            className={inputCls}
            value={f.status}
            onChange={(e) => setF({ ...f, status: e.target.value })}
          >
            <option value="">Status: todos</option>
            {Object.entries(STATUS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {Object.values(f).some(Boolean) && (
          <Button variant="outline" className="mb-3" onClick={() => setF(filtrosVazios)}>
            Limpar filtros
          </Button>
        )}
        {q.isPending ? (
          <p role="status">Carregando processos…</p>
        ) : q.isError ? (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>
              Não foi possível carregar os processos. Isso não significa que a lista esteja vazia.
            </p>
            <Button variant="outline" onClick={() => q.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : !lista.length ? (
          <Empty
            icon={Scale}
            title={
              Object.values(f).some(Boolean)
                ? "Nenhum processo corresponde aos filtros"
                : arquivados
                  ? "Nenhum processo arquivado"
                  : "Nenhum processo ativo"
            }
            text={
              arquivados
                ? "Processos concluídos ou encerrados aparecerão aqui."
                : "Cadastre um processo para acompanhá-lo nesta lista."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  {[
                    "Processo",
                    "Clientes",
                    "Parte contrária",
                    "Área",
                    "Tribunal / vara",
                    "Responsável",
                    "Status",
                    "Próximo prazo",
                    "Ações",
                  ].map((label) => (
                    <th key={label} scope="col" className="px-2 py-3">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/40">
                    <td className="max-w-60 px-2 py-3">
                      <button
                        className="text-left font-medium text-primary hover:underline"
                        onClick={() => setAberto(p.id)}
                      >
                        {p.numero || p.titulo}
                      </button>
                      {p.numero && <p className="text-xs text-muted-foreground">{p.titulo}</p>}
                    </td>
                    <td className="max-w-48 px-2 py-3">
                      {p.processo_clientes
                        .map((c) => c.clientes?.nome)
                        .filter(Boolean)
                        .join(", ") || "Sem cliente vinculado"}
                    </td>
                    <td className="px-2 py-3">{p.parte_contraria || "—"}</td>
                    <td className="px-2 py-3">{p.area || "—"}</td>
                    <td className="px-2 py-3">
                      {[p.tribunal, p.vara].filter(Boolean).join(" / ") || "—"}
                    </td>
                    <td className="px-2 py-3">
                      {p.profiles?.nome_completo || p.profiles?.email || "Não definido"}
                    </td>
                    <td className="px-2 py-3">
                      <StatusBadge status={p.status}>{STATUS[p.status]}</StatusBadge>
                    </td>
                    <td className="px-2 py-3 text-xs">
                      {prazos.isError ? (
                        "Indisponível"
                      ) : prazos.isPending ? (
                        "Carregando…"
                      ) : proximosPrazos.get(p.id) ? (
                        <>
                          <p>
                            {formatarData(proximosPrazos.get(p.id)!.data_vencimento)} ·{" "}
                            {proximosPrazos.get(p.id)!.hora_vencimento?.slice(0, 5) ||
                              "Dia inteiro"}
                          </p>
                          <p className="text-muted-foreground">
                            {proximosPrazos.get(p.id)!.titulo}
                          </p>
                        </>
                      ) : (
                        "Sem prazo pendente"
                      )}
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex gap-1">
                        <Button
                          variant="outline"
                          aria-label={`Abrir ${p.titulo}`}
                          onClick={() => setAberto(p.id)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          disabled={!podeEditarProcesso(p, perfil.data?.profile?.id)}
                          aria-label={`Editar ${p.titulo}`}
                          onClick={() => {
                            setAberto(null);
                            setEditor({ processo: p });
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {estaArquivado(p) && (
                          <Button
                            variant="outline"
                            disabled={
                              reabrir.isPending || !podeEditarProcesso(p, perfil.data?.profile?.id)
                            }
                            aria-label={`Reabrir ${p.titulo}`}
                            onClick={() =>
                              window.confirm(
                                "Reabrir este processo como Em andamento? Os clientes e o histórico serão preservados.",
                              ) && reabrir.mutate(p)
                            }
                          >
                            <ArchiveRestore className="h-4 w-4" />
                          </Button>
                        )}
                        <ConfirmarExclusao
                          rotulo={`Excluir ${p.titulo}`}
                          titulo="Excluir processo?"
                          texto={`"${p.numero || p.titulo}" será apagado definitivamente, junto com o histórico, os vínculos com clientes e os documentos anexados. Esta ação não pode ser desfeita.`}
                          disabled={!podeEditarRegistro(p, perfil.data?.profile?.id)}
                          onConfirm={() => excluir(p)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Prazos com data final informada manualmente. Consulte honorários e despesas na aba
          Financeiro do processo.
        </p>
      </Panel>
      {editor && (
        <ProcessoEditor
          processo={editor.processo}
          onClose={() => setEditor(null)}
          onSaved={(id) => {
            setEditor(null);
            setAberto(id);
          }}
        />
      )}
      {!editor && detalhes && (
        <ProcessoDetalhes
          key={detalhes.id}
          processo={detalhes}
          onClose={() => setAberto(null)}
          onEdit={() => {
            setAberto(null);
            setEditor({ processo: detalhes });
          }}
        />
      )}
      {aberto && !detalhes && q.isSuccess && (
        <p role="alert" className="text-sm text-destructive">
          O processo solicitado não está disponível nesta conta.
        </p>
      )}
    </div>
  );
}
