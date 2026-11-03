-- Agenda interna do hub. O conector Google será autorizado/configurado separadamente.
-- Instalar somente este SQL no mesmo banco, antes de atualizar os arquivos.
BEGIN;
CREATE TABLE IF NOT EXISTS public.compromissos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL CHECK(length(trim(titulo)) BETWEEN 1 AND 250),
  tipo text NOT NULL DEFAULT 'reuniao' CHECK(tipo IN ('audiencia','reuniao','atendimento','diligencia','prazo','outro')),
  descricao text,
  inicio_data date NOT NULL,
  inicio_hora time without time zone,
  fim_data date NOT NULL,
  fim_hora time without time zone,
  dia_inteiro boolean NOT NULL DEFAULT false,
  local text,
  link text CHECK(link IS NULL OR link ~* '^https?://[^[:space:]]+$'),
  processo_id uuid REFERENCES public.processos(id) ON DELETE RESTRICT,
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE RESTRICT,
  responsavel_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  prazo_id uuid UNIQUE REFERENCES public.prazos(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'agendado' CHECK(status IN ('agendado','realizado','cancelado')),
  lembrete_minutos integer NOT NULL DEFAULT 30 CHECK(lembrete_minutos IN (0,15,30,60,1440)),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT compromisso_intervalo_valido CHECK (
    (dia_inteiro AND inicio_hora IS NULL AND fim_hora IS NULL AND fim_data>=inicio_data)
    OR (NOT dia_inteiro AND inicio_hora IS NOT NULL AND fim_hora IS NOT NULL AND (fim_data,fim_hora)>(inicio_data,inicio_hora))
  )
);
CREATE INDEX IF NOT EXISTS compromissos_inicio_idx ON public.compromissos(inicio_data);
CREATE INDEX IF NOT EXISTS compromissos_processo_idx ON public.compromissos(processo_id);
ALTER TABLE public.compromissos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.compromissos FROM PUBLIC,anon;
GRANT SELECT,INSERT,UPDATE ON public.compromissos TO authenticated;
GRANT ALL ON public.compromissos TO service_role;
DROP POLICY IF EXISTS "Membros ativos consultam agenda" ON public.compromissos;
CREATE POLICY "Membros ativos consultam agenda" ON public.compromissos FOR SELECT TO authenticated USING(public.is_active_member(auth.uid()));
DROP POLICY IF EXISTS "Membros ativos criam compromissos" ON public.compromissos;
CREATE POLICY "Membros ativos criam compromissos" ON public.compromissos FOR INSERT TO authenticated WITH CHECK(public.is_active_member(auth.uid()));
DROP POLICY IF EXISTS "Membros ativos editam compromissos" ON public.compromissos;
CREATE POLICY "Membros ativos editam compromissos" ON public.compromissos FOR UPDATE TO authenticated USING(public.is_active_member(auth.uid())) WITH CHECK(public.is_active_member(auth.uid()));
CREATE OR REPLACE FUNCTION public.compromissos_before_write() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 NEW.titulo:=trim(NEW.titulo);
 NEW.link:=NULLIF(trim(NEW.link),'');
 IF TG_OP='INSERT' THEN
   NEW.created_by:=auth.uid(); NEW.created_at:=now();
 ELSE
   NEW.id:=OLD.id;NEW.created_by:=OLD.created_by;NEW.created_at:=OLD.created_at;
   -- Compromissos originados em prazo não podem ser ligados a outro prazo por edição.
   IF OLD.prazo_id IS NOT NULL THEN NEW.prazo_id:=OLD.prazo_id; END IF;
 END IF;
 NEW.updated_by:=auth.uid();NEW.updated_at:=now();RETURN NEW;
END;$$;
DROP TRIGGER IF EXISTS compromissos_before_write ON public.compromissos;
CREATE TRIGGER compromissos_before_write BEFORE INSERT OR UPDATE ON public.compromissos FOR EACH ROW EXECUTE FUNCTION public.compromissos_before_write();
REVOKE ALL ON FUNCTION public.compromissos_before_write() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.agenda_criar_do_prazo(p_prazo uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE p public.prazos%ROWTYPE; existente uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_prazo::text,0));
 SELECT id INTO existente FROM public.compromissos WHERE prazo_id=p_prazo;
 IF FOUND THEN RETURN existente; END IF;
 SELECT * INTO p FROM public.prazos WHERE id=p_prazo;
 IF NOT FOUND THEN RAISE EXCEPTION 'Prazo indisponível' USING ERRCODE='P0002'; END IF;
 IF p.status NOT IN ('pendente','em_andamento') THEN RAISE EXCEPTION 'Selecione um prazo ou tarefa pendente' USING ERRCODE='22023'; END IF;
 INSERT INTO public.compromissos(titulo,tipo,descricao,inicio_data,fim_data,dia_inteiro,processo_id,responsavel_id,prazo_id,lembrete_minutos)
 VALUES(left('Prazo: '||p.titulo,250),'prazo',CASE WHEN p.hora_vencimento IS NOT NULL THEN 'Horário limite do prazo: '||to_char(p.hora_vencimento,'HH24:MI')||' (America/Sao_Paulo). ' ELSE '' END||'Criado a partir do controle de prazos. Alterações de data e status nos dois módulos são independentes.',p.data_vencimento,p.data_vencimento,true,p.processo_id,p.responsavel_id,p.id,1440)
 RETURNING id INTO existente;
 RETURN existente;
END;$$;
REVOKE ALL ON FUNCTION public.agenda_criar_do_prazo(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.agenda_criar_do_prazo(uuid) TO authenticated;
COMMIT;
