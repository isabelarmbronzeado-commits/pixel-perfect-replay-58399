import { useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";
import { Button } from "@/components/hub/forms";
import { formatarData } from "@/lib/documento";
import { podeExcluirDocumentoCliente } from "@/lib/acesso-privado";
import type { Tables } from "@/integrations/supabase/types";

type Documento = Tables<"processo_documentos">;
export function ProcessoDocumentos({
  processoId,
  donoId,
  readOnly = false,
}: {
  processoId: string;
  donoId?: string | undefined;
  readOnly?: boolean;
}) {
  const qc = useQueryClient();
  const perfil = useProfile();
  const input = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const q = useQuery({
    queryKey: ["documentos", processoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processo_documentos")
        .select("*")
        .eq("processo_id", processoId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const extensao = file.name.split(".").pop()?.toLowerCase();
      if (
        !extensao ||
        !["pdf", "png", "jpg", "jpeg", "doc", "docx", "xls", "xlsx", "txt"].includes(extensao)
      )
        throw new Error("Formato não aceito. Use PDF, imagem, Word, Excel ou TXT.");
      if (file.size === 0 || file.size > 20 * 1024 * 1024)
        throw new Error("O arquivo deve ter conteúdo e no máximo 20 MB.");
      const path = `${processoId}/${crypto.randomUUID()}.${extensao}`;
      const { error: storageError } = await supabase.storage
        .from("documentos")
        .upload(path, file, { upsert: false });
      if (storageError)
        throw new Error(
          "Não foi possível enviar o arquivo. Confira se o armazenamento privado está configurado e tente novamente.",
        );
      const { error } = await supabase.from("processo_documentos").insert({
        processo_id: processoId,
        nome: file.name,
        storage_path: path,
        tamanho: file.size,
        tipo_mime: file.type || null,
      });
      if (error) {
        const { error: cleanup } = await supabase.storage.from("documentos").remove([path]);
        throw new Error(
          cleanup
            ? "O arquivo foi enviado, mas não pôde ser vinculado ao processo. Remova o arquivo sem vínculo pelo painel de armazenamento antes de tentar novamente."
            : "O cadastro do documento falhou. O envio foi desfeito; tente novamente.",
        );
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["documentos", processoId] });
      setArquivo(null);
      if (input.current) input.current.value = "";
      toast.success("Documento enviado e vinculado ao processo.");
    },
    onError: (e) => toast.error(e.message),
  });
  const baixar = useMutation({
    mutationFn: async (d: Documento) => {
      // Download autenticado; não cria link público nem abre HTML enviado no próprio app.
      const { data, error } = await supabase.storage.from("documentos").download(d.storage_path);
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
        .from("documentos")
        .remove([d.storage_path]);
      if (storageError)
        throw new Error("Não foi possível remover o arquivo. O registro foi preservado.");
      const { data, error } = await supabase
        .from("processo_documentos")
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
      qc.invalidateQueries({ queryKey: ["documentos", processoId] });
      toast.success("Documento removido.");
    },
    onError: (e) => toast.error(e.message),
  });
  function escolher(e: ChangeEvent<HTMLInputElement>) {
    setArquivo(e.target.files?.[0] ?? null);
  }
  return (
    <div className="space-y-4">
      <p className="rounded-md bg-muted p-3 text-sm">
        Documentos privados · Até 20 MB por arquivo. Mantenha uma cópia externa dos documentos; o
        backup do banco não substitui o backup dos arquivos.
      </p>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm">
            Arquivo
            <input
              ref={input}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.txt"
              className="mt-1 block max-w-full text-sm"
              onChange={escolher}
              disabled={upload.isPending}
            />
          </label>
          <Button
            disabled={!arquivo || upload.isPending}
            onClick={() => arquivo && upload.mutate(arquivo)}
          >
            <Upload className="h-4 w-4" />
            {upload.isPending ? "Enviando…" : "Enviar documento"}
          </Button>
        </div>
      )}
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
                  disabled={baixar.isPending || remover.isPending}
                  onClick={() => baixar.mutate(d)}
                  aria-label={`Baixar ${d.nome}`}
                >
                  <Download className="h-4 w-4" />
                  Baixar
                </Button>
                {!readOnly &&
                  podeExcluirDocumentoCliente(d, donoId, perfil.data?.profile?.id) && (
                  <Button
                    variant="danger"
                    disabled={remover.isPending || upload.isPending}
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
