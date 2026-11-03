import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { MessageCircle, Pencil, Plus, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Empty, PageHeader, Panel } from "@/components/hub/kit";
import { Button, Field, inputCls } from "@/components/hub/forms";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cnpjValido, cpfValido, formatarDocumento, linkWhatsApp, soDigitos, STATUS_LABEL } from "@/lib/documento";

export const Route = createFileRoute("/_authenticated/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Pessoas físicas e jurídicas atendidas pelo escritório." },
      { property: "og:title", content: "Clientes · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Pessoas físicas e jurídicas atendidas pelo escritório." },
    ],
  }),
  component: ClientesPage,
});

type Cliente = {
  id: string; tipo: "PF" | "PJ"; nome: string; documento: string | null; email: string | null;
  telefone: string | null; endereco: string | null; observacoes: string | null;
  processo_clientes: { processos: { id: string; titulo: string; numero: string | null; status: string; arquivado: boolean } | null }[];
};

const vazio = { tipo: "PF" as "PF" | "PJ", nome: "", documento: "", email: "", telefone: "", endereco: "", observacoes: "" };

function ClientesPage() {
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [edit, setEdit] = useState<{ id?: string; v: typeof vazio } | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const { data: clientes = [], isLoading } = useQuery({
    queryKey: ["clientes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clientes")
        .select("id,tipo,nome,documento,email,telefone,endereco,observacoes,processo_clientes(processos(id,titulo,numero,status,arquivado))")
        .order("nome");
      if (error) throw error;
      return data as unknown as Cliente[];
    },
  });

  const salvar = useMutation({
    mutationFn: async ({ id, v }: { id?: string; v: typeof vazio }) => {
      const row = {
        tipo: v.tipo, nome: v.nome.trim(), documento: v.documento ? soDigitos(v.documento) : null,
        email: v.email.trim() || null, telefone: v.telefone.trim() || null,
        endereco: v.endereco.trim() || null, observacoes: v.observacoes.trim() || null,
      };
      const { error } = id ? await supabase.from("clientes").update(row).eq("id", id) : await supabase.from("clientes").insert(row);
      if (error) throw error;
    },
    onSuccess: (_, { id }) => {
      toast.success(id ? "Cliente atualizado." : "Cliente cadastrado.");
      setEdit(null);
      qc.invalidateQueries({ queryKey: ["clientes"] });
    },
    onError: (e: { code?: string }) =>
      setErro(e.code === "23505" ? "Já existe um cliente com este CPF/CNPJ." : "Não foi possível salvar. Tente novamente."),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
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

  const termo = busca.toLowerCase().trim();
  const lista = clientes.filter((c) => !termo || c.nome.toLowerCase().includes(termo) || (c.documento ?? "").includes(soDigitos(termo) || "§"));
  const set = (k: keyof typeof vazio, val: string) => edit && setEdit({ ...edit, v: { ...edit.v, [k]: val } });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Clientes"
        subtitle="Pessoas físicas e jurídicas atendidas pelo escritório."
        actions={<Button onClick={() => { setErro(null); setEdit({ v: vazio }); }}><Plus className="h-4 w-4" />Novo cliente</Button>}
      />
      <Panel title={`Registros (${clientes.length})`} action={
        <div className="relative w-56 max-w-full">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <input aria-label="Buscar cliente" placeholder="Nome ou CPF/CNPJ" className={`${inputCls} pl-8`} value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      }>
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : lista.length === 0 ? (
          <Empty icon={Users} title={clientes.length ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"} text="Cadastre clientes com CPF/CNPJ, contato e endereço." />
        ) : (
          <ul className="divide-y divide-border">
            {lista.map((c) => {
              const wa = c.telefone ? linkWhatsApp(c.telefone) : null;
              const procs = c.processo_clientes.map((pc) => pc.processos).filter(Boolean);
              return (
                <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{c.nome} <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{c.tipo}</span></p>
                    <p className="text-xs text-muted-foreground">{[c.documento && formatarDocumento(c.documento), c.email, c.telefone].filter(Boolean).join(" · ") || "Sem contato"}</p>
                    {procs.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {procs.map((p) => (
                          <Link key={p!.id} to="/processos/$id" params={{ id: p!.id }} className="rounded border border-border px-1.5 py-0.5 text-xs text-primary hover:bg-muted">
                            {p!.numero || p!.titulo} · {STATUS_LABEL[p!.status]}
                          </Link>
                        ))}
                      </div>
                    )}
                    {c.observacoes && <p className="mt-1 text-xs italic text-muted-foreground">{c.observacoes}</p>}
                  </div>
                  <div className="flex gap-2">
                    {wa && <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-sm hover:bg-muted"><MessageCircle className="h-4 w-4 text-copper" />WhatsApp</a>}
                    <Button variant="outline" aria-label={`Editar ${c.nome}`} onClick={() => { setErro(null); setEdit({ id: c.id, v: { tipo: c.tipo, nome: c.nome, documento: c.documento ? formatarDocumento(c.documento) : "", email: c.email ?? "", telefone: c.telefone ?? "", endereco: c.endereco ?? "", observacoes: c.observacoes ?? "" } }); }}>
                      <Pencil className="h-4 w-4" />Editar
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>{edit?.id ? "Editar cliente" : "Novo cliente"}</DialogTitle></DialogHeader>
          {edit && (
            <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
              <Field label="Tipo">
                <select className={inputCls} value={edit.v.tipo} onChange={(e) => set("tipo", e.target.value)}>
                  <option value="PF">Pessoa física</option><option value="PJ">Pessoa jurídica</option>
                </select>
              </Field>
              <Field label={edit.v.tipo === "PF" ? "CPF" : "CNPJ"}><input className={inputCls} value={edit.v.documento} onChange={(e) => set("documento", e.target.value)} /></Field>
              <Field label="Nome" className="sm:col-span-2"><input className={inputCls} value={edit.v.nome} onChange={(e) => set("nome", e.target.value)} /></Field>
              <Field label="E-mail"><input className={inputCls} type="email" value={edit.v.email} onChange={(e) => set("email", e.target.value)} /></Field>
              <Field label="Telefone"><input className={inputCls} value={edit.v.telefone} onChange={(e) => set("telefone", e.target.value)} /></Field>
              <Field label="Endereço" className="sm:col-span-2"><input className={inputCls} value={edit.v.endereco} onChange={(e) => set("endereco", e.target.value)} /></Field>
              <Field label="Observações internas" className="sm:col-span-2"><textarea rows={3} className={inputCls} value={edit.v.observacoes} onChange={(e) => set("observacoes", e.target.value)} /></Field>
              {erro && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2">{erro}</p>}
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button>
                <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? "Salvando…" : "Salvar"}</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
