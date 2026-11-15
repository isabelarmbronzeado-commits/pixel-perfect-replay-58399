BEGIN;

CREATE TABLE IF NOT EXISTS public.hub_notificacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destinatario_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  autor_nome text NOT NULL,
  processo_id uuid,
  compromisso_id uuid REFERENCES public.compromissos(id) ON DELETE CASCADE,
  criada_em timestamptz NOT NULL DEFAULT now(),
  lida_em timestamptz,
  CHECK (num_nonnulls(processo_id, compromisso_id) = 1),
  FOREIGN KEY (processo_id, destinatario_id)
    REFERENCES public.processo_participantes(processo_id, usuario_id) ON DELETE CASCADE,
  UNIQUE (processo_id, destinatario_id),
  UNIQUE (compromisso_id, destinatario_id)
);
CREATE INDEX IF NOT EXISTS hub_notificacoes_destinatario_idx
  ON public.hub_notificacoes (destinatario_id, criada_em DESC, id DESC);

ALTER TABLE public.hub_notificacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hub_notificacoes FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE (lida_em) ON public.hub_notificacoes TO authenticated;
DROP POLICY IF EXISTS notificacoes_proprias_select ON public.hub_notificacoes;
CREATE POLICY notificacoes_proprias_select ON public.hub_notificacoes
  FOR SELECT TO authenticated USING (
    destinatario_id = (SELECT auth.uid()) AND (SELECT public.is_active_member(auth.uid()))
  );
DROP POLICY IF EXISTS notificacoes_proprias_update ON public.hub_notificacoes;
CREATE POLICY notificacoes_proprias_update ON public.hub_notificacoes
  FOR UPDATE TO authenticated USING (
    destinatario_id = (SELECT auth.uid()) AND (SELECT public.is_active_member(auth.uid()))
  ) WITH CHECK (
    destinatario_id = (SELECT auth.uid()) AND (SELECT public.is_active_member(auth.uid()))
  );

-- Preserva participações mantidas numa edição. O processo é bloqueado por
-- salvar_processo_hub, que continua gravando o processo e seus vínculos juntos.
CREATE OR REPLACE FUNCTION public.salvar_processo_compartilhado(
  p_id uuid, p_dados jsonb, p_clientes uuid[], p_participantes uuid[]
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  registro uuid;
  u uuid;
  participantes uuid[] := coalesce(p_participantes, ARRAY[]::uuid[]);
BEGIN
  IF p_id IS NOT NULL THEN PERFORM public.hub_exigir_dono('processos', p_id); END IF;
  IF cardinality(participantes) > 100 THEN RAISE EXCEPTION 'Participantes demais'; END IF;
  FOREACH u IN ARRAY participantes LOOP
    IF u IS NULL OR u = auth.uid() OR NOT public.is_active_member(u) THEN
      RAISE EXCEPTION 'Participante inválido' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  registro := public.salvar_processo_hub(p_id, p_dados, p_clientes);
  DELETE FROM public.processo_participantes
    WHERE processo_id = registro AND NOT (usuario_id = ANY(participantes));
  INSERT INTO public.processo_participantes (processo_id, usuario_id)
    SELECT registro, id FROM unnest(participantes) AS participante(id)
    ON CONFLICT DO NOTHING;
  RETURN registro;
END;
$$;
REVOKE ALL ON FUNCTION public.salvar_processo_compartilhado(uuid, jsonb, uuid[], uuid[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_processo_compartilhado(uuid, jsonb, uuid[], uuid[])
  TO authenticated;

CREATE OR REPLACE FUNCTION public.hub_notificar_processo_compartilhado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.hub_notificacoes (destinatario_id, autor_nome, processo_id)
    SELECT NEW.usuario_id, p.nome_completo, NEW.processo_id
    FROM public.processos AS processo
    JOIN public.profiles AS p ON p.id = processo.proprietario_id
    WHERE processo.id = NEW.processo_id AND p.id <> NEW.usuario_id
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.hub_notificar_processo_compartilhado()
  FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS hub_notificar_processo_compartilhado ON public.processo_participantes;
CREATE TRIGGER hub_notificar_processo_compartilhado
  AFTER INSERT ON public.processo_participantes
  FOR EACH ROW EXECUTE FUNCTION public.hub_notificar_processo_compartilhado();

CREATE OR REPLACE FUNCTION public.hub_notificar_compromisso_compartilhado()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  anteriores uuid[] := ARRAY[]::uuid[];
  atuais uuid[] := ARRAY[]::uuid[];
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status <> 'cancelado' THEN anteriores := OLD.participantes; END IF;
  IF NEW.status <> 'cancelado' THEN atuais := NEW.participantes; END IF;
  IF atuais = anteriores THEN RETURN NEW; END IF;

  DELETE FROM public.hub_notificacoes
    WHERE compromisso_id = NEW.id AND NOT (destinatario_id = ANY(atuais));
  INSERT INTO public.hub_notificacoes (destinatario_id, autor_nome, compromisso_id)
    SELECT participante.id, autor.nome_completo, NEW.id
    FROM unnest(atuais) AS participante(id)
    JOIN public.profiles AS autor ON autor.id = NEW.proprietario_id
    WHERE participante.id <> autor.id AND NOT (participante.id = ANY(anteriores))
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.hub_notificar_compromisso_compartilhado()
  FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS hub_notificar_compromisso_compartilhado ON public.compromissos;
CREATE TRIGGER hub_notificar_compromisso_compartilhado
  AFTER INSERT OR UPDATE OF participantes, status ON public.compromissos
  FOR EACH ROW EXECUTE FUNCTION public.hub_notificar_compromisso_compartilhado();

CREATE OR REPLACE FUNCTION public.hub_listar_notificacoes()
RETURNS TABLE (
  id uuid, processo_id uuid, compromisso_id uuid, autor_nome text, titulo text,
  criada_em timestamptz, lida_em timestamptz, nao_lidas integer
) LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT n.id, n.processo_id, n.compromisso_id, n.autor_nome, coalesce(p.titulo, c.titulo),
         n.criada_em, n.lida_em, (count(*) FILTER (WHERE n.lida_em IS NULL) OVER ())::integer
  FROM public.hub_notificacoes AS n
  LEFT JOIN public.processos AS p ON p.id = n.processo_id
  LEFT JOIN public.compromissos AS c ON c.id = n.compromisso_id
  WHERE n.destinatario_id = (SELECT auth.uid()) AND (p.id IS NOT NULL OR c.id IS NOT NULL)
  ORDER BY n.criada_em DESC, n.id DESC
  LIMIT 50
$$;
REVOKE ALL ON FUNCTION public.hub_listar_notificacoes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hub_listar_notificacoes() TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
