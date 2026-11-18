ALTER TABLE public.hub_notificacoes
  ADD COLUMN evento_google_id text,
  ADD COLUMN evento_titulo text,
  ADD COLUMN evento_dia_inteiro boolean;

ALTER TABLE public.hub_notificacoes DROP CONSTRAINT hub_notificacoes_check;
ALTER TABLE public.hub_notificacoes ADD CONSTRAINT hub_notificacoes_check
  CHECK (num_nonnulls(processo_id, compromisso_id, evento_google_id) = 1);
ALTER TABLE public.hub_notificacoes DROP CONSTRAINT hub_notificacoes_lembrete_check;
ALTER TABLE public.hub_notificacoes ADD CONSTRAINT hub_notificacoes_lembrete_check
  CHECK ((tipo = 'adicao' AND evento_google_id IS NULL)
    OR (tipo = 'lembrete' AND num_nonnulls(compromisso_id, evento_google_id) = 1 AND inicio IS NOT NULL));
ALTER TABLE public.hub_notificacoes ADD CONSTRAINT hub_notificacoes_evento_google_formato
  CHECK (evento_google_id IS NULL OR evento_google_id ~ '^[A-Za-z0-9_-]{1,1024}$');

CREATE UNIQUE INDEX hub_notificacoes_lembrete_google_key
  ON public.hub_notificacoes (evento_google_id, destinatario_id, inicio)
  WHERE tipo = 'lembrete' AND evento_google_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.hub_push_lembretes_google(p_eventos jsonb)
RETURNS integer
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  dono uuid;
  n integer;
BEGIN
  SELECT c.google_proprietario INTO dono
  FROM public.hub_config_privada c
  JOIN public.profiles p ON p.id = c.google_proprietario AND p.ativo
  LIMIT 1;
  IF dono IS NULL OR p_eventos IS NULL OR jsonb_typeof(p_eventos) <> 'array' THEN
    RETURN 0;
  END IF;

  INSERT INTO public.hub_notificacoes
    (destinatario_id, evento_google_id, evento_titulo, evento_dia_inteiro, tipo, inicio)
  SELECT DISTINCT ON (e.id)
    dono, e.id, left(coalesce(nullif(trim(e.titulo), ''), '(Sem título)'), 300),
    coalesce(e.dia_inteiro, false), 'lembrete', h.inicio
  FROM jsonb_to_recordset(p_eventos)
    AS e(id text, titulo text, inicio_data date, inicio_hora time, dia_inteiro boolean)
  CROSS JOIN LATERAL (
    SELECT ((e.inicio_data + CASE WHEN coalesce(e.dia_inteiro, false) THEN time '09:00'
      ELSE e.inicio_hora END) AT TIME ZONE 'America/Sao_Paulo') AS inicio
  ) h
  WHERE e.id ~ '^[A-Za-z0-9_-]{1,1024}$'
    AND e.inicio_data IS NOT NULL
    AND (coalesce(e.dia_inteiro, false) OR e.inicio_hora IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM public.agenda_google_vinculos v WHERE v.evento_id = e.id)
    AND now() >= h.inicio - interval '30 minutes'
    AND now() < CASE WHEN coalesce(e.dia_inteiro, false)
      THEN ((e.inicio_data + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
      ELSE h.inicio END
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$function$;
REVOKE ALL ON FUNCTION public.hub_push_lembretes_google(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_push_lembretes_google(jsonb) TO service_role;

DROP FUNCTION public.hub_listar_notificacoes();
CREATE FUNCTION public.hub_listar_notificacoes()
RETURNS TABLE(id uuid, processo_id uuid, compromisso_id uuid, evento_google_id text, autor_nome text,
  titulo text, criada_em timestamp with time zone, lida_em timestamp with time zone,
  nao_lidas integer, tipo text, inicio timestamp with time zone, dia_inteiro boolean)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT n.id, n.processo_id, n.compromisso_id, n.evento_google_id, n.autor_nome,
         coalesce(p.titulo, c.titulo, n.evento_titulo),
         n.criada_em, n.lida_em, (count(*) FILTER (WHERE n.lida_em IS NULL) OVER ())::integer,
         n.tipo, n.inicio, coalesce(c.dia_inteiro, n.evento_dia_inteiro, false)
  FROM public.hub_notificacoes AS n
  LEFT JOIN public.processos AS p ON p.id = n.processo_id
  LEFT JOIN public.compromissos AS c ON c.id = n.compromisso_id
  WHERE n.destinatario_id = (SELECT auth.uid())
    AND (p.id IS NOT NULL OR c.id IS NOT NULL OR n.evento_google_id IS NOT NULL)
  ORDER BY n.criada_em DESC, n.id DESC
  LIMIT 50
$function$;
REVOKE ALL ON FUNCTION public.hub_listar_notificacoes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hub_listar_notificacoes() TO authenticated, service_role;

DROP FUNCTION public.hub_push_reservar();
CREATE FUNCTION public.hub_push_reservar()
RETURNS TABLE(id uuid, token uuid, usuario_id uuid, endpoint text, p256dh text, segredo text,
  notificacao_id uuid, tipo text, assunto text, alvo text, audiencia boolean, dia_inteiro boolean,
  minutos integer)
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  DELETE FROM public.hub_push_envios WHERE retentar_em < now() - interval '2 days';

  DELETE FROM public.hub_notificacoes n USING public.compromissos c
  WHERE n.tipo = 'lembrete' AND n.compromisso_id = c.id AND n.lida_em IS NULL
    AND (c.status <> 'agendado'
      OR n.inicio <> ((c.inicio_data + coalesce(c.inicio_hora, time '09:00')) AT TIME ZONE 'America/Sao_Paulo'));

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
      CASE WHEN n.processo_id IS NOT NULL THEN 'processo'
        WHEN n.compromisso_id IS NOT NULL THEN 'compromisso'
        ELSE 'google' END AS a,
      coalesce(n.processo_id::text, n.compromisso_id::text, n.evento_google_id) AS destino,
      coalesce(c.tipo = 'audiencia', false) AS aud,
      coalesce(c.dia_inteiro, n.evento_dia_inteiro, false) AS di,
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
REVOKE ALL ON FUNCTION public.hub_push_reservar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_push_reservar() TO service_role;