CREATE TABLE public.checklist_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  titulo text NOT NULL CHECK (length(trim(titulo)) BETWEEN 1 AND 200),
  urgente boolean NOT NULL DEFAULT false,
  anotacao text CHECK (anotacao IS NULL OR length(anotacao) <= 5000),
  concluido boolean NOT NULL DEFAULT false,
  concluido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX checklist_itens_usuario_idx ON public.checklist_itens(usuario_id, concluido, created_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.checklist_itens TO authenticated;
GRANT ALL ON public.checklist_itens TO service_role;
ALTER TABLE public.checklist_itens ENABLE ROW LEVEL SECURITY;

CREATE POLICY checklist_select ON public.checklist_itens FOR SELECT TO authenticated
  USING (usuario_id = auth.uid() AND public.is_active_member(auth.uid()));
CREATE POLICY checklist_insert ON public.checklist_itens FOR INSERT TO authenticated
  WITH CHECK (usuario_id = auth.uid() AND public.is_active_member(auth.uid()));
CREATE POLICY checklist_update ON public.checklist_itens FOR UPDATE TO authenticated
  USING (usuario_id = auth.uid() AND public.is_active_member(auth.uid()))
  WITH CHECK (usuario_id = auth.uid());
CREATE POLICY checklist_delete ON public.checklist_itens FOR DELETE TO authenticated
  USING (usuario_id = auth.uid() AND public.is_active_member(auth.uid()));

CREATE OR REPLACE FUNCTION public.checklist_before_write()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  NEW.titulo := trim(NEW.titulo);
  NEW.anotacao := NULLIF(trim(NEW.anotacao), '');
  IF TG_OP = 'INSERT' THEN
    NEW.usuario_id := auth.uid();
    NEW.created_at := now();
  ELSE
    NEW.id := OLD.id; NEW.usuario_id := OLD.usuario_id; NEW.created_at := OLD.created_at;
  END IF;
  IF NEW.concluido AND (TG_OP = 'INSERT' OR NOT OLD.concluido) THEN NEW.concluido_em := now();
  ELSIF NOT NEW.concluido THEN NEW.concluido_em := NULL;
  ELSE NEW.concluido_em := OLD.concluido_em; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.checklist_before_write() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER checklist_before_write BEFORE INSERT OR UPDATE ON public.checklist_itens
  FOR EACH ROW EXECUTE FUNCTION public.checklist_before_write();