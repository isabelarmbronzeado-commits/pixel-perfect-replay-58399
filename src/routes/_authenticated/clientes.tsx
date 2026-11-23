import { ClienteDocumentos } from "@/components/hub/clientes/ClienteDocumentos";
import { StatusBadge } from "@/components/hub/StatusBadge";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { FolderOpen, MessageCircle, Pencil, Plus, Search, Share2, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Empty, PageHeader, Panel } from "@/components/hub/kit";
import { Button, Field, inputCls } from "@/components/hub/forms";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { normalizarBusca } from "@/lib/processos";
import { ConfirmarExclusao } from "@/components/hub/ConfirmarExclusao";
import { excluirRegistro } from "@/lib/exclusao";
import { useProfile } from "@/hooks/use-profile";
import { bancoPrivado, podeCompartilharCliente, podeEditarRegistro } from "@/lib/acesso-privado";
import {
  cnpjValido,
  cpfValido,
  formatarDocumento,
  linkWhatsApp,
  soDigitos,
  STATUS_LABEL,
} from "@/lib/documento";

export const Route = createFileRoute("/_authenticated/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Pessoas físicas e jurídicas atendidas pelo escritório." },
      { property: "og:title", content: "Clientes · Bronzeado Advocacia | Hub" },
      {
        property: "og:description",
        content: "Pessoas físicas e jurídicas atendidas pelo escritório.",
      },
    ],
  }),
  component: ClientesPage,
});

type Cliente = {
  id: string;
  tipo: "PF" | "PJ";
  nome: string;
  documento: string | null;
  email: string | null;
  telefone: string | null;
  endereco: string | null;
  observacoes: string | null;
  proprietario_id: string;
  cliente_participantes: { usuario_id: string }[];
  processo_clientes: {
    processos: {
      id: string;
      titulo: string;
      numero: string | null;
      status: string;
      arquivado: boolean;
    } | null;
  }[];
};

const vazio = {
  tipo: "PF" as "PF" | "PJ",
  nome: "",
  documento: "",
  email: "",
  telefone: "",
  endereco: "",
  observacoes: "",
};

function ClientesPage() {
  const qc = useQueryClient();
  const perfil = useProfile();
  async function excluir(c: Cliente) {
    try {
      await excluirRegistro(supabase, "clientes", c.id);
    } catch (e) {
      toast.error((e as Error).message);
      throw e;
    }
    toast.success("Cliente excluído.");
    qc.invalidateQueries({ queryKey: ["clientes"] });
    qc.invalidateQueries({ queryKey: ["opcoes-processo"] });
  }
  const [pasta, setPasta] = useState<{ id: string; nome: string; dono: string } | null>(null);
  const [ocupadoDocumentos, setOcupadoDocumentos] = useState(false);
  const [busca, setBusca] = useState("");
  const [edit, setEdit] = useState<{
    id?: string;
    dono?: string;
    v: typeof vazio;
    compartilhados: string[];
  } | null>(null);
  const meuId = perfil.data?.profile?.id;
  const equipe = useQuery({
    queryKey: ["equipe"],
    queryFn: async () => {
      const { data, error } = await bancoPrivado(supabase).rpc("hub_equipe");
      if (error) throw error;
      return data ?? [];
    },
  });
  const nomeMembro = (id: string) =>
    equipe.data?.find((p) => p.id === id)?.nome_completo || "outro perfil";
  const [erro, setErro] = useState<string | null>(null);

  const {
    data: clientes = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["clientes"],
    queryFn: async () => {
      const registros: Cliente[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("clientes")
          .select(
            "id,tipo,nome,documento,email,telefone,endereco,observacoes,proprietario_id,cliente_participantes(usuario_id),processo_clientes(processos(id,titulo,numero,status,arquivado))",
          )
          .order("nome")
          .order("id")
          .range(from, from + 499);
        if (error) throw error;
        registros.push(...data);
        if (data.length < 500) break;
      }
      return registros;
    },
  });

  const salvar = useMutation({
    mutationFn: async ({
      id,
      dono,
      v,
      compartilhados,
    }: {
      id?: string;
      dono?: string;
      v: typeof vazio;
      compartilhados: string[];
    }) => {
      const row = {
        tipo: v.tipo,
        nome: v.nome.trim(),
        documento: v.documento ? soDigitos(v.documento) : null,
        email: v.email.trim() || null,
        telefone: v.telefone.trim() || null,
        endereco: v.endereco.trim() || null,
        observacoes: v.observacoes.trim() || null,
      };
      const { data, error } = id
        ? await supabase.from("clientes").update(row).eq("id", id).select("id").single()
        : await supabase.from("clientes").insert(row).select("id").single();
      if (error) throw error;
      if (podeCompartilharCliente(dono, meuId)) {
        const { error: ec } = await supabase.rpc("hub_definir_participantes_cliente", {
          p_cliente: data.id,
          p_participantes: compartilhados,
        });
        if (ec) throw Object.assign(new Error("compartilhamento"), { compartilhamento: true });
      }
    },
    onSuccess: (_, { id }) => {
      toast.success(id ? "Cliente atualizado." : "Cliente cadastrado.");
      setEdit(null);
      qc.invalidateQueries({ queryKey: ["clientes"] });
      qc.invalidateQueries({ queryKey: ["opcoes-processo"] });
      qc.invalidateQueries({ queryKey: ["processos"] });
      qc.invalidateQueries({ queryKey: ["financeiro"] });
      qc.invalidateQueries({ queryKey: ["agenda"] });
    },
    onError: (e: { code?: string; compartilhamento?: boolean }) => {
      qc.invalidateQueries({ queryKey: ["clientes"] });
      setErro(
        e.compartilhamento
          ? "Os dados foram salvos, mas o compartilhamento não foi atualizado. Tente salvar novamente."
          : e.code === "23505"
            ? "Já existe um cliente com este CPF/CNPJ."
            : "Não foi possível salvar. Tente novamente.",
      );
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!edit || salvar.isPending) return;
    setErro(null);
    const v = edit.v;
    if (!v.nome.trim()) return setErro("Informe o nome.");
    if (v.documento) {
      const ok = v.tipo === "PF" ? cpfValido(v.documento) : cnpjValido(v.documento);
      if (!ok) return setErro(v.tipo === "PF" ? "CPF inválido." : "CNPJ inválido.");
    }
    if (v.email && !/^\S+@\S+\.\S+$/.test(v.email)) return setErro("E-mail inválido.");
    salvar.mutate(edit);
  }

  const termo = normalizarBusca(busca);
  const lista = clientes.filter(
    (c) =>
      !termo ||
      normalizarBusca(c.nome).includes(termo) ||
      (c.documento ?? "").includes(soDigitos(termo) || "§"),
  );
  const set = (k: keyof typeof vazio, val: string) =>
    edit && setEdit({ ...edit, v: { ...edit.v, [k]: val } });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Clientes"
        subtitle="Pessoas físicas e jurídicas atendidas pelo escritório."
        actions={
          <Button
            onClick={() => {
              setErro(null);
              setEdit({ v: vazio, compartilhados: [] });
            }}
          >
            <Plus className="h-4 w-4" />
            Novo cliente
          </Button>
        }
      />
      <Panel
        title={isError ? "Registros indisponíveis" : `Registros (${clientes.length})`}
        action={
          <div className="relative w-56 max-w-full">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              aria-label="Buscar cliente"
              placeholder="Nome ou CPF/CNPJ"
              className={`${inputCls} pl-8`}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
        }
      >
        {isError ? (
          <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>
              Não foi possível carregar os clientes. Isso não significa que não existam registros.
            </p>
            <Button variant="outline" onClick={() => refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : lista.length === 0 ? (
          <Empty
            icon={Users}
            title={clientes.length ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}
            text="Cadastre clientes com CPF/CNPJ, contato e endereço."
          />
        ) : (
          <ul className="divide-y divide-border">
            {lista.map((c) => {
              const wa = c.telefone ? linkWhatsApp(c.telefone) : null;
              const procs = c.processo_clientes.map((pc) => pc.processos).filter(Boolean);
              return (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      <button
                        type="button"
                        className="text-left underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                        onClick={() => setPasta({ id: c.id, nome: c.nome, dono: c.proprietario_id })}
                        aria-label={`Abrir documentos de ${c.nome}`}
                      >
                        {c.nome}
                      </button>{" "}
                      <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                        {c.tipo}
                      </span>
                      {c.proprietario_id !== meuId ? (
                        <span className="ml-1 inline-flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-xs text-accent-foreground">
                          <Share2 className="h-3 w-3" />
                          Compartilhado por {nomeMembro(c.proprietario_id)}
                        </span>
                      ) : c.cliente_participantes.length > 0 ? (
                        <span
                          className="ml-1 inline-flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-xs text-accent-foreground"
                          title={c.cliente_participantes.map((p) => nomeMembro(p.usuario_id)).join(", ")}
                        >
                          <Share2 className="h-3 w-3" />
                          Compartilhado com{" "}
                          {c.cliente_participantes.map((p) => nomeMembro(p.usuario_id)).join(", ")}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[c.documento && formatarDocumento(c.documento), c.email, c.telefone]
                        .filter(Boolean)
                        .join(" · ") || "Sem contato"}
                    </p>
                    {procs.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {procs.map((p) => (
                          <Link
                            key={p!.id}
                            to={
                              p!.arquivado || p!.status === "concluido" || p!.status === "encerrado"
                                ? "/arquivados"
                                : "/processos"
                            }
                            search={{ processo: p!.id }}
                            className="rounded border border-border px-1.5 py-0.5 text-xs text-primary hover:bg-muted"
                          >
                            {p!.numero || p!.titulo} ·{" "}
                            <StatusBadge status={p!.status}>{STATUS_LABEL[p!.status]}</StatusBadge>
                          </Link>
                        ))}
                      </div>
                    )}
                    {c.endereco && (
                      <p className="mt-1 text-xs text-muted-foreground">{c.endereco}</p>
                    )}
                    {c.observacoes && (
                      <p className="mt-1 text-xs italic text-muted-foreground">{c.observacoes}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setPasta({ id: c.id, nome: c.nome, dono: c.proprietario_id })}>
                      <FolderOpen className="h-4 w-4" />
                      Documentos
                    </Button>
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-sm hover:bg-muted"
                      >
                        <MessageCircle className="h-4 w-4 text-copper" />
                        WhatsApp
                      </a>
                    )}
                    <Button
                      variant="outline"
                      aria-label={`Editar ${c.nome}`}
                      onClick={() => {
                        setErro(null);
                        setEdit({
                          id: c.id,
                          dono: c.proprietario_id,
                          compartilhados: c.cliente_participantes.map((p) => p.usuario_id),
                          v: {
                            tipo: c.tipo,
                            nome: c.nome,
                            documento: c.documento ? formatarDocumento(c.documento) : "",
                            email: c.email ?? "",
                            telefone: c.telefone ?? "",
                            endereco: c.endereco ?? "",
                            observacoes: c.observacoes ?? "",
                          },
                        });
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                      Editar
                    </Button>
                    <ConfirmarExclusao
                      rotulo={`Excluir ${c.nome}`}
                      titulo="Excluir cliente?"
                      texto={`"${c.nome}" e os documentos anexados ao cadastro serão apagados definitivamente. Esta ação não pode ser desfeita.`}
                      disabled={!podeEditarRegistro(c, perfil.data?.profile?.id)}
                      onConfirm={() => excluir(c)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Dialog open={!!pasta} onOpenChange={(o) => !o && !ocupadoDocumentos && setPasta(null)}>
        <DialogContent
          className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
          onEscapeKeyDown={(e) => ocupadoDocumentos && e.preventDefault()}
          onPointerDownOutside={(e) => ocupadoDocumentos && e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5 shrink-0" />
              Documentos do cliente
            </DialogTitle>
            <DialogDescription className="break-words">
              {pasta?.nome} · Contratos, procurações e outros documentos do cadastro.
            </DialogDescription>
          </DialogHeader>
          {pasta && (
            <ClienteDocumentos
              key={pasta.id}
              clienteId={pasta.id}
              donoId={pasta.dono}
              onBusyChange={setOcupadoDocumentos}
            />
          )}
          <div className="flex justify-end">
            <Button variant="outline" disabled={ocupadoDocumentos} onClick={() => setPasta(null)}>
              Fechar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!edit} onOpenChange={(o) => !o && !salvar.isPending && setEdit(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{edit?.id ? "Editar cliente" : "Novo cliente"}</DialogTitle>
            <DialogDescription>
              Nome é obrigatório. Os demais dados podem ser preenchidos depois.
            </DialogDescription>
          </DialogHeader>
          {edit && (
            <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
              <fieldset disabled={salvar.isPending} className="contents">
                <Field label="Tipo">
                  <select
                    className={inputCls}
                    value={edit.v.tipo}
                    onChange={(e) => set("tipo", e.target.value)}
                  >
                    <option value="PF">Pessoa física</option>
                    <option value="PJ">Pessoa jurídica</option>
                  </select>
                </Field>
                <Field label={edit.v.tipo === "PF" ? "CPF" : "CNPJ"}>
                  <input
                    className={inputCls}
                    value={edit.v.documento}
                    onChange={(e) => set("documento", e.target.value)}
                  />
                </Field>
                <Field label="Nome *" className="sm:col-span-2">
                  <input
                    required
                    maxLength={250}
                    className={inputCls}
                    value={edit.v.nome}
                    onChange={(e) => set("nome", e.target.value)}
                  />
                </Field>
                <Field label="E-mail">
                  <input
                    className={inputCls}
                    type="email"
                    value={edit.v.email}
                    onChange={(e) => set("email", e.target.value)}
                  />
                </Field>
                <Field label="Telefone">
                  <input
                    className={inputCls}
                    value={edit.v.telefone}
                    onChange={(e) => set("telefone", e.target.value)}
                  />
                </Field>
                <Field label="Endereço" className="sm:col-span-2">
                  <input
                    className={inputCls}
                    value={edit.v.endereco}
                    onChange={(e) => set("endereco", e.target.value)}
                  />
                </Field>
                <Field label="Observações internas" className="sm:col-span-2">
                  <textarea
                    rows={3}
                    className={inputCls}
                    value={edit.v.observacoes}
                    onChange={(e) => set("observacoes", e.target.value)}
                  />
                </Field>
                {podeCompartilharCliente(edit.dono, meuId) ? (
                  <fieldset className="rounded-md border border-border p-3 sm:col-span-2">
                    <legend className="px-1 text-sm font-medium">Compartilhar com</legend>
                    <p className="mb-2 text-xs text-muted-foreground">
                      Quem receber poderá ver e editar os dados, enviar documentos e usar este
                      cliente nos próprios processos. Só você poderá excluir o cliente e mudar o
                      compartilhamento.
                    </p>
                    {equipe.isError ? (
                      <p className="text-sm text-destructive">
                        Não foi possível carregar a equipe.
                      </p>
                    ) : (
                      (() => {
                        const outros = (equipe.data ?? []).filter(
                          (p) =>
                            p.id !== meuId && (p.ativo || edit.compartilhados.includes(p.id)),
                        );
                        return outros.length === 0 ? (
                          <p className="text-sm text-muted-foreground">
                            {equipe.isLoading ? "Carregando equipe…" : "Nenhum outro perfil ativo."}
                          </p>
                        ) : (
                          outros.map((p) => (
                            <label key={p.id} className="my-2 flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                checked={edit.compartilhados.includes(p.id)}
                                onChange={(e) =>
                                  setEdit({
                                    ...edit,
                                    compartilhados: e.target.checked
                                      ? [...edit.compartilhados, p.id]
                                      : edit.compartilhados.filter((id) => id !== p.id),
                                  })
                                }
                              />
                              {p.nome_completo || "Perfil sem nome"}
                              {!p.ativo && (
                                <span className="text-xs text-muted-foreground">(inativo)</span>
                              )}
                            </label>
                          ))
                        );
                      })()
                    )}
                  </fieldset>
                ) : (
                  <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground sm:col-span-2">
                    Cliente compartilhado por {nomeMembro(edit.dono ?? "")}. Você pode editar os
                    dados; excluir e mudar o compartilhamento ficam com quem cadastrou.
                  </p>
                )}
              </fieldset>
              {erro && (
                <p
                  role="alert"
                  className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2"
                >
                  {erro}
                </p>
              )}
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button variant="outline" disabled={salvar.isPending} onClick={() => setEdit(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={salvar.isPending}>
                  {salvar.isPending ? "Salvando…" : "Salvar"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
