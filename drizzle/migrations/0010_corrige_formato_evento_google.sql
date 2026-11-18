ALTER TABLE public.hub_notificacoes DROP CONSTRAINT hub_notificacoes_evento_google_formato;
ALTER TABLE public.hub_notificacoes ADD CONSTRAINT hub_notificacoes_evento_google_formato
  CHECK (evento_google_id IS NULL OR (evento_google_id ~ '^[A-Za-z0-9_-]+$' AND length(evento_google_id) <= 1024));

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
  WHERE e.id ~ '^[A-Za-z0-9_-]+$' AND length(e.id) <= 1024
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