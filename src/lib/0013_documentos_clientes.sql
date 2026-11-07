BEGIN;
-- Pasta própria; não altera arquivos nem permissões dos documentos de processos.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('documentos-clientes', 'documentos-clientes', false, 20971520,
  ARRAY['application/pdf','image/png','image/jpeg','application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain','application/octet-stream'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 20971520,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE TABLE IF NOT EXISTS public.cliente_documentos (
  id uuid PRIMARY KEY,
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE RESTRICT,
  nome text NOT NULL CHECK (length(trim(nome)) BETWEEN 1 AND 250 AND nome !~ '[[:cntrl:]/\\]'),
  storage_path text NOT NULL UNIQUE,
  tamanho bigint NOT NULL CHECK (tamanho > 0 AND tamanho <= 20971520),
  tipo_mime text,
  enviado_por uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (storage_path ~ ('^' || cliente_id::text || '/' || id::text || '\.(pdf|png|jpg|jpeg|doc|docx|xls|xlsx|txt)$'))
);
CREATE INDEX IF NOT EXISTS cliente_documentos_cliente_idx ON public.cliente_documentos(cliente_id, created_at DESC, id);
ALTER TABLE public.cliente_documentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cliente_documentos FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.cliente_documentos TO authenticated;
GRANT ALL ON public.cliente_documentos TO service_role;

-- Identificadores aleatórios no caminho; nunca nome ou CPF. Sem permissão UPDATE/upsert.
CREATE OR REPLACE FUNCTION public.cliente_documento_caminho_valido(caminho text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
 SELECT caminho ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|png|jpg|jpeg|doc|docx|xls|xlsx|txt)$'
   AND EXISTS (SELECT 1 FROM public.clientes c WHERE c.id::text = split_part(caminho, '/', 1));
$$;
REVOKE ALL ON FUNCTION public.cliente_documento_caminho_valido(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cliente_documento_caminho_valido(text) TO authenticated;

DROP POLICY IF EXISTS "Pasta cliente leitura" ON storage.objects;
CREATE POLICY "Pasta cliente leitura" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'documentos-clientes' AND public.is_active_member(auth.uid())
  AND public.cliente_documento_caminho_valido(name));
DROP POLICY IF EXISTS "Pasta cliente envio" ON storage.objects;
CREATE POLICY "Pasta cliente envio" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'documentos-clientes' AND public.is_active_member(auth.uid())
  AND owner_id = auth.uid()::text AND public.cliente_documento_caminho_valido(name));
DROP POLICY IF EXISTS "Pasta cliente exclusao" ON storage.objects;
CREATE POLICY "Pasta cliente exclusao" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'documentos-clientes' AND public.is_active_member(auth.uid())
  AND (public.has_role(auth.uid(), 'admin') OR (owner_id = auth.uid()::text
    AND NOT EXISTS (SELECT 1 FROM public.cliente_documentos d WHERE d.storage_path = name))));

DROP POLICY IF EXISTS "Cliente documentos leitura" ON public.cliente_documentos;
CREATE POLICY "Cliente documentos leitura" ON public.cliente_documentos FOR SELECT TO authenticated
USING (public.is_active_member(auth.uid()));
DROP POLICY IF EXISTS "Cliente documentos cadastro" ON public.cliente_documentos;
CREATE POLICY "Cliente documentos cadastro" ON public.cliente_documentos FOR INSERT TO authenticated
WITH CHECK (public.is_active_member(auth.uid()) AND enviado_por = auth.uid()
  AND EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'documentos-clientes'
    AND o.name = storage_path AND o.owner_id = auth.uid()::text
    AND (o.metadata->>'size')::bigint = tamanho));
DROP POLICY IF EXISTS "Cliente documentos exclusao" ON public.cliente_documentos;
CREATE POLICY "Cliente documentos exclusao" ON public.cliente_documentos FOR DELETE TO authenticated
USING (public.is_active_member(auth.uid()) AND public.has_role(auth.uid(), 'admin')
  AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'documentos-clientes' AND o.name = storage_path));
COMMIT;
