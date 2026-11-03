-- Vincula os compromissos do hub ao calendário Google, com reserva para evitar gravações concorrentes.
BEGIN;
CREATE TABLE IF NOT EXISTS public.agenda_google_vinculos (
 compromisso_id uuid PRIMARY KEY REFERENCES public.compromissos(id) ON DELETE RESTRICT,
 evento_id text NOT NULL UNIQUE CHECK(length(evento_id) BETWEEN 1 AND 1024 AND evento_id ~ '^[a-zA-Z0-9_-]+$'),
 etag text,estado text NOT NULL DEFAULT 'pendente' CHECK(estado IN ('pendente','sincronizado','erro','cancelado')),
 operacao_id uuid,reservado_ate timestamptz,updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.agenda_google_vinculos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.agenda_google_vinculos FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.agenda_google_vinculos TO authenticated;
GRANT ALL ON public.agenda_google_vinculos TO service_role;
DROP POLICY IF EXISTS "Membros ativos leem vinculos Google" ON public.agenda_google_vinculos;
CREATE POLICY "Membros ativos leem vinculos Google" ON public.agenda_google_vinculos FOR SELECT TO authenticated USING(public.is_active_member(auth.uid()));
CREATE OR REPLACE FUNCTION public.agenda_google_preparar(p_id uuid,p_dados jsonb,p_google_id text DEFAULT NULL,p_etag text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid:=p_id; v public.agenda_google_vinculos%ROWTYPE; c public.compromissos%ROWTYPE; op uuid:=gen_random_uuid();
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';END IF;
 IF p_google_id IS NOT NULL THEN SELECT compromisso_id INTO v_id FROM public.agenda_google_vinculos WHERE evento_id=p_google_id;v_id:=coalesce(v_id,p_id);END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_id::text, 1));
 SELECT * INTO v FROM public.agenda_google_vinculos WHERE compromisso_id=v_id FOR UPDATE;
 IF v.reservado_ate>now() THEN RAISE EXCEPTION 'Outra gravação está em andamento. Aguarde e tente novamente.' USING ERRCODE='55P03';END IF;
 IF p_google_id IS NOT NULL AND v.evento_id IS NOT NULL AND v.evento_id<>p_google_id THEN RAISE EXCEPTION 'Vínculo incompatível' USING ERRCODE='22023';END IF;
 IF v.estado='cancelado' AND p_dados->>'status'<>'cancelado' THEN RAISE EXCEPTION 'Compromisso cancelado: crie um novo agendamento.' USING ERRCODE='22023';END IF;
 c:=jsonb_populate_record(NULL::public.compromissos,p_dados);
 INSERT INTO public.compromissos(id,titulo,tipo,descricao,inicio_data,inicio_hora,fim_data,fim_hora,dia_inteiro,local,link,processo_id,cliente_id,responsavel_id,status,lembrete_minutos)
 VALUES(v_id,c.titulo,c.tipo,c.descricao,c.inicio_data,c.inicio_hora,c.fim_data,c.fim_hora,c.dia_inteiro,c.local,c.link,c.processo_id,c.cliente_id,c.responsavel_id,c.status,c.lembrete_minutos)
 ON CONFLICT(id) DO UPDATE SET titulo=excluded.titulo,tipo=excluded.tipo,descricao=excluded.descricao,inicio_data=excluded.inicio_data,inicio_hora=excluded.inicio_hora,fim_data=excluded.fim_data,fim_hora=excluded.fim_hora,dia_inteiro=excluded.dia_inteiro,local=excluded.local,link=excluded.link,processo_id=excluded.processo_id,cliente_id=excluded.cliente_id,responsavel_id=excluded.responsavel_id,status=excluded.status,lembrete_minutos=excluded.lembrete_minutos
 RETURNING * INTO c;
 INSERT INTO public.agenda_google_vinculos(compromisso_id,evento_id,etag,estado,operacao_id,reservado_ate)
 VALUES(v_id,coalesce(p_google_id,'hub'||replace(v_id::text,'-','')),p_etag,'pendente',op,now()+interval '2 minutes')
 ON CONFLICT(compromisso_id) DO UPDATE SET estado='pendente',operacao_id=op,reservado_ate=now()+interval '2 minutes',updated_at=now()
 RETURNING * INTO v;
 RETURN jsonb_build_object('compromisso',to_jsonb(c),'vinculo',to_jsonb(v));
END;$$;
CREATE OR REPLACE FUNCTION public.agenda_google_finalizar(p_id uuid,p_operacao uuid,p_estado text,p_etag text DEFAULT NULL,p_evento jsonb DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v public.agenda_google_vinculos%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';END IF;
 IF p_estado NOT IN ('sincronizado','cancelado','erro') THEN RAISE EXCEPTION 'Estado inválido';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text, 1));
 SELECT * INTO v FROM public.agenda_google_vinculos WHERE compromisso_id=p_id FOR UPDATE;
 IF NOT FOUND OR v.operacao_id IS DISTINCT FROM p_operacao THEN RETURN false;END IF;
 UPDATE public.agenda_google_vinculos SET estado=p_estado,etag=coalesce(p_etag,etag),operacao_id=NULL,reservado_ate=NULL,updated_at=now() WHERE compromisso_id=p_id;
 IF p_estado='cancelado' THEN UPDATE public.compromissos SET status='cancelado' WHERE id=p_id;
 ELSIF p_estado='sincronizado' AND p_evento IS NOT NULL THEN
 UPDATE public.compromissos SET titulo=p_evento->>'titulo',inicio_data=(p_evento->>'inicio_data')::date,fim_data=(p_evento->>'fim_data')::date,inicio_hora=(p_evento->>'inicio_hora')::time,fim_hora=(p_evento->>'fim_hora')::time,dia_inteiro=(p_evento->>'dia_inteiro')::boolean,local=nullif(p_evento->>'local',''),descricao=nullif(p_evento->>'descricao',''),link=nullif(p_evento->>'reuniao','') WHERE id=p_id;
 END IF;
 RETURN true;
END;$$;
REVOKE ALL ON FUNCTION public.agenda_google_preparar(uuid,jsonb,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.agenda_google_finalizar(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.agenda_google_preparar(uuid,jsonb,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.agenda_google_finalizar(uuid,uuid,text,text,jsonb) TO authenticated;
COMMIT;
