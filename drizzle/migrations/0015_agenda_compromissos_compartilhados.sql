BEGIN;

-- Exige as regras de propriedade e de acesso ao Google instaladas em 0014.
DO $$
BEGIN
  IF to_regprocedure('public.hub_dono(text,uuid)') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'compromissos'
         AND policyname = 'individual_update'
     ) THEN
    RAISE EXCEPTION 'Instale a atualização de perfis privados (0014) antes desta migração.';
  END IF;
END;
$$;

ALTER TABLE public.compromissos
  ADD COLUMN IF NOT EXISTS participantes uuid[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.compromisso_validar_participantes()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  -- Alterações de horário, cancelamento e sincronização preservam a lista.
  IF TG_OP = 'UPDATE' AND NEW.participantes IS NOT DISTINCT FROM OLD.participantes THEN
    RETURN NEW;
  END IF;
  IF cardinality(NEW.participantes) > 100 OR EXISTS (
    SELECT 1 FROM unnest(NEW.participantes) AS participante(id)
    WHERE id IS NULL OR id = NEW.proprietario_id OR NOT public.is_active_member(id)
  ) THEN
    RAISE EXCEPTION 'Selecione somente outros membros ativos do escritório.' USING ERRCODE = '22023';
  END IF;
  NEW.participantes := ARRAY(SELECT DISTINCT id FROM unnest(NEW.participantes) AS participante(id) ORDER BY id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.compromisso_validar_participantes() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS compromisso_validar_participantes ON public.compromissos;
CREATE TRIGGER compromisso_validar_participantes
BEFORE INSERT OR UPDATE OF participantes ON public.compromissos
FOR EACH ROW EXECUTE FUNCTION public.compromisso_validar_participantes();

DROP POLICY IF EXISTS individual_select ON public.compromissos;
CREATE POLICY individual_select ON public.compromissos FOR SELECT TO authenticated USING (
  public.is_active_member(auth.uid()) AND (
    proprietario_id = auth.uid()
    OR public.hub_pode_processo(processo_id)
    OR (status <> 'cancelado' AND auth.uid() = ANY(participantes))
  )
);

-- O compromisso e a lista são gravados juntos, antes da sincronização externa.
CREATE OR REPLACE FUNCTION public.agenda_google_preparar_com_participantes(
  p_id uuid, p_dados jsonb, p_google_id text, p_etag text, p_participantes uuid[]
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  preparado jsonb;
  compromisso_id uuid;
BEGIN
  preparado := public.agenda_google_preparar(p_id, p_dados, p_google_id, p_etag);
  compromisso_id := (preparado #>> '{compromisso,id}')::uuid;
  PERFORM public.hub_exigir_dono('compromissos', compromisso_id);
  UPDATE public.compromissos SET participantes = p_participantes WHERE id = compromisso_id;
  RETURN preparado;
END;
$$;
REVOKE ALL ON FUNCTION public.agenda_google_preparar_com_participantes(uuid,jsonb,text,text,uuid[])
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.agenda_google_preparar_com_participantes(uuid,jsonb,text,text,uuid[])
TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
