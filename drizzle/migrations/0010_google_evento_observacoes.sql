-- Observações internas por evento da Agenda Jurídica. Não modifica eventos no Google.
BEGIN;
CREATE TABLE IF NOT EXISTS public.google_evento_observacoes (
 calendario_id text NOT NULL DEFAULT '215bbdc62989af91d4af4fa4dc240a44bbe33d0e2e3f2c512fdd8f1aada60e92@group.calendar.google.com'
 CHECK (calendario_id='215bbdc62989af91d4af4fa4dc240a44bbe33d0e2e3f2c512fdd8f1aada60e92@group.calendar.google.com'),
 evento_id text NOT NULL CHECK (length(trim(evento_id)) BETWEEN 1 AND 1024),
 observacoes text NOT NULL DEFAULT '' CHECK (length(observacoes)<=10000),
 created_by uuid DEFAULT auth.uid(),created_at timestamptz NOT NULL DEFAULT now(),
 updated_by uuid DEFAULT auth.uid(),updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (calendario_id,evento_id)
);
ALTER TABLE public.google_evento_observacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.google_evento_observacoes FROM PUBLIC,anon;
GRANT SELECT,INSERT,UPDATE ON public.google_evento_observacoes TO authenticated;
GRANT ALL ON public.google_evento_observacoes TO service_role;
DROP POLICY IF EXISTS "Membros ativos leem observacoes Google" ON public.google_evento_observacoes;
CREATE POLICY "Membros ativos leem observacoes Google" ON public.google_evento_observacoes FOR SELECT TO authenticated USING(public.is_active_member(auth.uid()));
DROP POLICY IF EXISTS "Membros ativos criam observacoes Google" ON public.google_evento_observacoes;
CREATE POLICY "Membros ativos criam observacoes Google" ON public.google_evento_observacoes FOR INSERT TO authenticated WITH CHECK(public.is_active_member(auth.uid()));
DROP POLICY IF EXISTS "Membros ativos editam observacoes Google" ON public.google_evento_observacoes;
CREATE POLICY "Membros ativos editam observacoes Google" ON public.google_evento_observacoes FOR UPDATE TO authenticated USING(public.is_active_member(auth.uid())) WITH CHECK(public.is_active_member(auth.uid()));
CREATE OR REPLACE FUNCTION public.google_evento_observacoes_touch() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN NEW.created_by:=auth.uid();NEW.created_at:=now();
 ELSE NEW.calendario_id:=OLD.calendario_id;NEW.evento_id:=OLD.evento_id;NEW.created_by:=OLD.created_by;NEW.created_at:=OLD.created_at;END IF;
 NEW.updated_by:=auth.uid();NEW.updated_at:=now();RETURN NEW;
END;$$;
DROP TRIGGER IF EXISTS google_evento_observacoes_touch ON public.google_evento_observacoes;
CREATE TRIGGER google_evento_observacoes_touch BEFORE INSERT OR UPDATE ON public.google_evento_observacoes FOR EACH ROW EXECUTE FUNCTION public.google_evento_observacoes_touch();
REVOKE ALL ON FUNCTION public.google_evento_observacoes_touch() FROM PUBLIC,anon,authenticated;
COMMIT;
