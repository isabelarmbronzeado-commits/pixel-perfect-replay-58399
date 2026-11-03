CREATE TABLE public.processo_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processo_id uuid NOT NULL REFERENCES public.processos(id) ON DELETE CASCADE,
  nome text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  tamanho bigint,
  tipo_mime text,
  enviado_por uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.processo_documentos TO authenticated;
GRANT ALL ON public.processo_documentos TO service_role;
ALTER TABLE public.processo_documentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Membros veem documentos" ON public.processo_documentos FOR SELECT TO authenticated USING (public.is_active_member(auth.uid()));
CREATE POLICY "Membros registram documentos" ON public.processo_documentos FOR INSERT TO authenticated WITH CHECK (public.is_active_member(auth.uid()) AND enviado_por = auth.uid());
CREATE POLICY "Admin apaga documentos" ON public.processo_documentos FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));