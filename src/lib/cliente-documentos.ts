import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type DocumentoCliente = {
  id: string;
  cliente_id: string;
  nome: string;
  storage_path: string;
  tamanho: number;
  tipo_mime: string | null;
  enviado_por: string | null;
  created_at: string;
};
type Banco = Database & {
  public: Database["public"] & {
    Tables: Database["public"]["Tables"] & {
      cliente_documentos: {
        Row: DocumentoCliente;
        Insert: {
          id: string;
          cliente_id: string;
          nome: string;
          storage_path: string;
          tamanho: number;
          tipo_mime?: string | null;
        };
        Update: never;
        Relationships: [];
      };
    };
  };
};
export const bancoDocumentosCliente = (banco: SupabaseClient<Database>) =>
  banco as unknown as SupabaseClient<Banco>;
export function validarArquivoCliente(file: Pick<File, "name" | "size">) {
  const extensao = file.name.split(".").pop()?.toLowerCase();
  if (
    !extensao ||
    !["pdf", "png", "jpg", "jpeg", "doc", "docx", "xls", "xlsx", "txt"].includes(extensao)
  )
    throw new Error("Formato não aceito. Use PDF, imagem, Word, Excel ou TXT.");
  if (file.size <= 0 || file.size > 20 * 1024 * 1024)
    throw new Error("O arquivo deve ter conteúdo e no máximo 20 MB.");
  if (!file.name.trim() || file.name.length > 250 || /[\x00-\x1f\x7f/\\]/.test(file.name))
    throw new Error(
      "Use um nome de arquivo de até 250 caracteres, sem barras ou caracteres de controle.",
    );
  return extensao;
}
