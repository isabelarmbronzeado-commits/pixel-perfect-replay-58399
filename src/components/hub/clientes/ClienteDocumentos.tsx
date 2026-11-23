import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";
import { Button } from "@/components/hub/forms";
import { formatarData } from "@/lib/documento";
import {
  bancoDocumentosCliente,
  validarArquivoCliente,
  type DocumentoCliente,
} from "@/lib/cliente-documentos";
import { podeExcluirDocumentoCliente } from "@/lib/acesso-privado";

type Documento = DocumentoCliente;
export function ClienteDocumentos({
  clienteId,
  donoId,
  onBusyChange,
}: {
  clienteId: string;
  donoId?: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const banco = bancoDocumentosCliente(supabase);
  const qc = useQueryClient();
  const perfil = useProfile();
  const input = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const q = useQuery({
    queryKey: ["cliente-documentos", clienteId],
    queryFn: async () => {
      const registros: Documento[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await banco
          .from("cliente_documentos")
          .select("*")
          .eq("cliente_id", clienteId)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, from + 499);
        if (error)
          throw new Error(
            "Não foi possível carregar a pasta. Confira a instalação de 0013_documentos_clientes.sql e sua sessão.",
          );
        registros.push(...data);
        if (data.length < 500) break;
      }
      return registros;
    },
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const extensao = validarArquivoCliente(file);
      const id = crypto.randomUUID();
      const path = `${clienteId}/${id}.${extensao}`;
      const { error: storageError } = await supabase.storage
        .from("documentos-clientes")
        .upload(path, file, { upsert: false });
      if (storageError)
        throw new Error(
          "Não foi possível enviar o arquivo. Confira se o armazenamento privado está configurado e tente novamente.",
        );
      const { error } = await banco.from("cliente_documentos").insert({
        id,
        cliente_id: clienteId,
        nome: file.name,
        storage_path: path,
        tamanho: file.size,
        tipo_mime: file.type || null,
      });
      if (error) {
        const { error: cleanup } = await supabase.storage
          .from("documentos-clientes")
          .remove([path]);
        throw new Error(
          cleanup
            ? "O arquivo foi enviado, mas não pôde ser vinculado ao cliente. Remova o arquivo sem vínculo pelo painel de armazenamento antes de tentar novamente."
            : "O cadastro do documento falhou. O envio foi desfeito; tente novamente.",
        );
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cliente-documentos", clienteId] });
      setArquivo(null);
      if (input.current) input.current.value = "";
      toast.success("Documento enviado e vinculado ao cliente.");
    },
    onError: (e) => toast.error(e.message),
  });
  const baixar = useMutation({
    mutationFn: async (d: Documento) => {
      // Download autenticado; não cria link público nem abre HTML enviado no próprio app.
      const { data, error } = await supabase.storage
        .from("documentos-clientes")
        .download(d.storage_path);
      if (error) throw error;
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = d.nome;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: () =>
      toast.error("Não foi possível baixar o documento. Confira sua sessão e tente novamente."),
  });
  const remover = useMutation({
    mutationFn: async (d: Documento) => {
      const { error: storageError } = await supabase.storage
        .from("documentos-clientes")
        .remove([d.storage_path]);
      if (storageError)
        throw new Error("Não foi possível remover o arquivo. O registro foi preservado.");
      const { data, error } = await banco
        .from("cliente_documentos")
        .delete()
        .eq("id", d.id)
        .select("id")
        .single();
      if (error || !data)
        throw new Error(
          "O arquivo foi removido, mas o registro permanece. Tente remover novamente para concluir.",
        );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cliente-documentos", clienteId] });
      toast.success("Documento removido.");
    },
    onError: (e) => toast.error(e.message),
  });
  const busy = upload.isPending || remover.isPending || baixar.isPending;
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  function escolher(e: ChangeEvent<HTMLInputElement>) {
    setArquivo(e.target.files?.[0] ?? null);
  }
  return (
    <div className="space-y-4">
      <p className="rounded-md bg-muted p-3 text-sm">
        Pasta privada deste cliente · Até 20 MB por arquivo. Os arquivos ficam no cadastro,
        independentemente dos processos. Mantenha também uma cópia de segurança dos arquivos.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm">
          Arquivo
          <input
            ref={input}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.txt"
            className="mt-1 block max-w-full text-sm"
            onChange={escolher}
            disabled={busy}
          />
        </label>
        <Button disabled={!arquivo || busy} onClick={() => arquivo && upload.mutate(arquivo)}>
          <Upload className="h-4 w-4" />
          {upload.isPending ? "Enviando…" : "Enviar documento"}
        </Button>
      </div>
      {q.isPending ? (
        <p>Carregando documentos…</p>
      ) : q.isError ? (
        <p role="alert">
          Não foi possível carregar os documentos.{" "}
          <button className="underline" onClick={() => q.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : !q.data.length ? (
        <p className="text-sm text-muted-foreground">Nenhum documento vinculado.</p>
      ) : (
        <ul className="divide-y divide-border">
          {q.data.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="break-all text-sm font-medium">{d.nome}</p>
                <p className="text-xs text-muted-foreground">
                  {formatarData(d.created_at)} ·{" "}
                  {d.tamanho === null
                    ? "Tamanho não informado"
                    : `${(d.tamanho / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} KB`}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => baixar.mutate(d)}
                  aria-label={`Baixar ${d.nome}`}
                >
                  <Download className="h-4 w-4" />
                  Baixar
                </Button>
                {podeExcluirDocumentoCliente(d, donoId, perfil.data?.profile?.id) && (
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() =>
                      window.confirm(
                        `Excluir definitivamente o documento “${d.nome}”? Esta ação não pode ser desfeita.`,
                      ) && remover.mutate(d)
                    }
                    aria-label={`Excluir ${d.nome}`}
                  >
                    <Trash2 className="h-4 w-4" />
                    Excluir
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
