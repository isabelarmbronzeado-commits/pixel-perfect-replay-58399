ALTER TABLE public.hub_notificacoes
  ADD COLUMN tipo text NOT NULL DEFAULT 'adicao' CHECK (tipo IN ('adicao', 'lembrete')),
  ADD COLUMN inicio timestamptz;
ALTER TABLE public.hub_notificacoes ALTER COLUMN autor_nome DROP NOT NULL;
ALTER TABLE public.hub_notificacoes
  ADD CONSTRAINT hub_notificacoes_lembrete_check
  CHECK (tipo = 'adicao' OR (compromisso_id IS NOT NULL AND inicio IS NOT NULL));
ALTER TABLE public.hub_notificacoes DROP CONSTRAINT hub_notificacoes_compromisso_id_destinatario_id_key;
CREATE UNIQUE INDEX hub_notificacoes_adicao_compromisso_key
  ON public.hub_notificacoes (compromisso_id, destinatario_id) WHERE tipo = 'adicao' AND compromisso_id IS NOT NULL;
CREATE UNIQUE INDEX hub_notificacoes_lembrete_key
  ON public.hub_notificacoes (compromisso_id, destinatario_id, inicio) WHERE tipo = 'lembrete';

CREATE OR REPLACE FUNCTION public.hub_notificar_compromisso_compartilhado()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  anteriores uuid[] := ARRAY[]::uuid[];
  atuais uuid[] := ARRAY[]::uuid[];
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status <> 'cancelado' THEN anteriores := OLD.participantes; END IF;
  IF NEW.status <> 'cancelado' THEN atuais := NEW.participantes; END IF;
  IF atuais = anteriores THEN RETURN NEW; END IF;

  DELETE FROM public.hub_notificacoes
    WHERE compromisso_id = NEW.id AND tipo = 'adicao' AND NOT (destinatario_id = ANY(atuais));
  INSERT INTO public.hub_notificacoes (destinatario_id, autor_nome, compromisso_id)
    SELECT participante.id, autor.nome_completo, NEW.id
    FROM unnest(atuais) AS participante(id)
    JOIN public.profiles AS autor ON autor.id = NEW.proprietario_id
    WHERE participante.id <> autor.id AND NOT (participante.id = ANY(anteriores))
    ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$function$;

DROP FUNCTION public.hub_listar_notificacoes();
CREATE FUNCTION public.hub_listar_notificacoes()
 RETURNS TABLE(id uuid, processo_id uuid, compromisso_id uuid, autor_nome text, titulo text,
   criada_em timestamptz, lida_em timestamptz, nao_lidas integer, tipo text, inicio timestamptz,
   dia_inteiro boolean)
 LANGUAGE sql STABLE SET search_path TO ''
AS $function$
  SELECT n.id, n.processo_id, n.compromisso_id, n.autor_nome, coalesce(p.titulo, c.titulo),
         n.criada_em, n.lida_em, (count(*) FILTER (WHERE n.lida_em IS NULL) OVER ())::integer,
         n.tipo, n.inicio, coalesce(c.dia_inteiro, false)
  FROM public.hub_notificacoes AS n
  LEFT JOIN public.processos AS p ON p.id = n.processo_id
  LEFT JOIN public.compromissos AS c ON c.id = n.compromisso_id
  WHERE n.destinatario_id = (SELECT auth.uid()) AND (p.id IS NOT NULL OR c.id IS NOT NULL)
  ORDER BY n.criada_em DESC, n.id DESC
  LIMIT 50
$function$;
REVOKE ALL ON FUNCTION public.hub_listar_notificacoes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hub_listar_notificacoes() TO authenticated, service_role;

CREATE TABLE public.hub_push_envios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notificacao_id uuid NOT NULL REFERENCES public.hub_notificacoes(id) ON DELETE CASCADE,
  dispositivo_id uuid NOT NULL REFERENCES public.agenda_push_dispositivos(id) ON DELETE CASCADE,
  token uuid NOT NULL,
  retentar_em timestamptz NOT NULL,
  tentativas integer NOT NULL DEFAULT 0,
  concluido boolean NOT NULL DEFAULT false,
  UNIQUE (notificacao_id, dispositivo_id)
);
REVOKE ALL ON public.hub_push_envios FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.hub_push_envios TO service_role;
ALTER TABLE public.hub_push_envios ENABLE ROW LEVEL SECURITY;
CREATE INDEX hub_push_envios_dispositivo_idx ON public.hub_push_envios (dispositivo_id);

CREATE FUNCTION public.hub_push_reservar()
 RETURNS TABLE(id uuid, token uuid, usuario_id uuid, endpoint text, p256dh text, segredo text,
   notificacao_id uuid, tipo text, assunto text, alvo uuid, audiencia boolean, dia_inteiro boolean,
   minutos integer)
 LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  DELETE FROM public.hub_push_envios WHERE retentar_em < now() - interval '2 days';

  -- Lembretes antigos que não valem mais (cancelado ou horário alterado).
  DELETE FROM public.hub_notificacoes n USING public.compromissos c
  WHERE n.tipo = 'lembrete' AND n.compromisso_id = c.id AND n.lida_em IS NULL
    AND (c.status <> 'agendado'
      OR n.inicio <> ((c.inicio_data + coalesce(c.inicio_hora, time '09:00')) AT TIME ZONE 'America/Sao_Paulo'));

  -- Lembrete 30 minutos antes (dia inteiro: 08:30 do dia).
  INSERT INTO public.hub_notificacoes (destinatario_id, compromisso_id, tipo, inicio)
  SELECT DISTINCT destinatario.usuario, c.id, 'lembrete', h.inicio
  FROM public.compromissos c
  CROSS JOIN LATERAL (
    SELECT ((c.inicio_data + coalesce(c.inicio_hora, time '09:00')) AT TIME ZONE 'America/Sao_Paulo') AS inicio
  ) h
  CROSS JOIN LATERAL (
    SELECT c.proprietario_id AS usuario
    UNION SELECT unnest(c.participantes)
    UNION SELECT pp.usuario_id FROM public.processo_participantes pp WHERE pp.processo_id = c.processo_id
  ) destinatario
  JOIN public.profiles perfil ON perfil.id = destinatario.usuario AND perfil.ativo
  WHERE c.status = 'agendado'
    AND c.inicio_data BETWEEN hoje - 1 AND hoje + 1
    AND now() >= h.inicio - interval '30 minutes'
    AND now() < CASE WHEN c.dia_inteiro
      THEN ((c.inicio_data + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
      ELSE h.inicio END
  ON CONFLICT DO NOTHING;

  RETURN QUERY
  WITH candidatos AS (
    SELECT n.id AS notificacao, d.id AS dispositivo, d.usuario_id AS usuario, d.endpoint AS ep,
      d.p256dh AS chave, d.segredo AS seg, n.tipo AS t,
      CASE WHEN n.processo_id IS NOT NULL THEN 'processo' ELSE 'compromisso' END AS a,
      coalesce(n.processo_id, n.compromisso_id) AS destino,
      coalesce(c.tipo = 'audiencia', false) AS aud,
      coalesce(c.dia_inteiro, false) AS di,
      CASE WHEN n.inicio IS NULL THEN 0
        ELSE greatest(0, ceil(extract(epoch FROM (n.inicio - now())) / 60))::int END AS mins,
      n.criada_em AS criada
    FROM public.hub_notificacoes n
    JOIN public.agenda_push_dispositivos d ON d.usuario_id = n.destinatario_id
    JOIN public.profiles perfil ON perfil.id = n.destinatario_id AND perfil.ativo
    LEFT JOIN public.compromissos c ON c.id = n.compromisso_id
    LEFT JOIN public.hub_push_envios e ON e.notificacao_id = n.id AND e.dispositivo_id = d.id
    WHERE n.lida_em IS NULL AND n.criada_em > now() - interval '15 minutes'
      AND (e.id IS NULL OR (NOT e.concluido AND e.retentar_em <= now() AND e.tentativas < 3))
    ORDER BY n.criada_em, n.id, d.id
    LIMIT 40
  ), reservados AS (
    INSERT INTO public.hub_push_envios AS e (notificacao_id, dispositivo_id, token, retentar_em)
    SELECT x.notificacao, x.dispositivo, gen_random_uuid(), now() + interval '50 seconds' FROM candidatos x
    ON CONFLICT (notificacao_id, dispositivo_id) DO UPDATE
      SET token = gen_random_uuid(), retentar_em = now() + interval '50 seconds',
          tentativas = e.tentativas + 1
      WHERE NOT e.concluido AND e.retentar_em <= now() AND e.tentativas < 3
    RETURNING e.id AS rid, e.token AS rtoken, e.notificacao_id AS rnot, e.dispositivo_id AS rdisp
  )
  SELECT r.rid, r.rtoken, x.usuario, x.ep, x.chave, x.seg, x.notificacao, x.t, x.a, x.destino,
         x.aud, x.di, x.mins
  FROM reservados r JOIN candidatos x ON x.notificacao = r.rnot AND x.dispositivo = r.rdisp;
END;
$function$;

CREATE FUNCTION public.hub_push_ainda_valido(p_id uuid, p_token uuid, p_usuario uuid)
 RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.hub_push_envios e
    JOIN public.agenda_push_dispositivos d ON d.id = e.dispositivo_id
    JOIN public.hub_notificacoes n ON n.id = e.notificacao_id
    LEFT JOIN public.compromissos c ON c.id = n.compromisso_id
    WHERE e.id = p_id AND e.token = p_token AND NOT e.concluido
      AND d.usuario_id = p_usuario AND n.destinatario_id = p_usuario
      AND public.is_active_member(p_usuario) AND n.lida_em IS NULL
      AND (n.compromisso_id IS NULL OR c.status = 'agendado')
  );
$function$;

CREATE FUNCTION public.hub_push_finalizar(p_id uuid, p_token uuid, p_resultado text)
 RETURNS void LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  IF p_resultado = 'expirado' THEN
    DELETE FROM public.agenda_push_dispositivos d USING public.hub_push_envios e
      WHERE e.id = p_id AND e.token = p_token AND e.dispositivo_id = d.id;
  ELSIF p_resultado IN ('enviado', 'rejeitado') THEN
    UPDATE public.hub_push_envios SET concluido = true WHERE id = p_id AND token = p_token;
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.hub_push_reservar() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hub_push_ainda_valido(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hub_push_finalizar(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_push_reservar() TO service_role;
GRANT EXECUTE ON FUNCTION public.hub_push_ainda_valido(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.hub_push_finalizar(uuid, uuid, text) TO service_role;