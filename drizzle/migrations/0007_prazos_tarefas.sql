-- Aplicar no SQL editor do MESMO banco do hub, antes dos novos arquivos.
-- Não calcula prazos jurídicos. Datas e horários são informados pelo usuário,
-- sempre no fuso America/Sao_Paulo. Não modifica clientes/processos existentes.
BEGIN;
CREATE TABLE IF NOT EXISTS public.prazos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL CHECK (length(trim(titulo)) BETWEEN 1 AND 250),
  descricao text,
  tipo text NOT NULL DEFAULT 'prazo' CHECK (tipo IN ('prazo', 'tarefa')),
  processo_id uuid REFERENCES public.processos(id) ON DELETE RESTRICT,
  responsavel_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  data_vencimento date NOT NULL,
  hora_vencimento time without time zone,
  prioridade text NOT NULL DEFAULT 'normal' CHECK (prioridade IN ('baixa', 'normal', 'alta', 'urgente')),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'em_andamento', 'concluido', 'cancelado')),
  lembrete_dias integer NOT NULL DEFAULT 3 CHECK (lembrete_dias IN (0,1,3,7)),
  concluido_em timestamptz,
  concluido_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT prazo_exige_processo CHECK (tipo <> 'prazo' OR processo_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS prazos_vencimento_idx ON public.prazos(data_vencimento, hora_vencimento);
CREATE INDEX IF NOT EXISTS prazos_processo_idx ON public.prazos(processo_id);
ALTER TABLE public.prazos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.prazos FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.prazos TO authenticated;
GRANT ALL ON public.prazos TO service_role;
DROP POLICY IF EXISTS "Membros ativos veem prazos" ON public.prazos;
CREATE POLICY "Membros ativos veem prazos" ON public.prazos FOR SELECT TO authenticated
  USING (public.is_active_member(auth.uid()));
DROP POLICY IF EXISTS "Membros ativos criam prazos" ON public.prazos;
CREATE POLICY "Membros ativos criam prazos" ON public.prazos FOR INSERT TO authenticated
  WITH CHECK (public.is_active_member(auth.uid()));
DROP POLICY IF EXISTS "Membros ativos atualizam prazos" ON public.prazos;
CREATE POLICY "Membros ativos atualizam prazos" ON public.prazos FOR UPDATE TO authenticated
  USING (public.is_active_member(auth.uid())) WITH CHECK (public.is_active_member(auth.uid()));

CREATE OR REPLACE FUNCTION public.prazos_before_write()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  NEW.titulo := trim(NEW.titulo);
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
    NEW.created_at := now();
  ELSE
    NEW.id := OLD.id;
    NEW.created_by := OLD.created_by;
    NEW.created_at := OLD.created_at;
  END IF;
  NEW.updated_by := auth.uid();
  NEW.updated_at := now();
  IF NEW.status = 'concluido' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.concluido_em := now();
      NEW.concluido_por := auth.uid();
    ELSIF OLD.status IS DISTINCT FROM 'concluido' THEN
      NEW.concluido_em := now();
      NEW.concluido_por := auth.uid();
    ELSE
      NEW.concluido_em := OLD.concluido_em;
      NEW.concluido_por := OLD.concluido_por;
    END IF;
  ELSE
    NEW.concluido_em := NULL;
    NEW.concluido_por := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS prazos_before_write ON public.prazos;
CREATE TRIGGER prazos_before_write BEFORE INSERT OR UPDATE ON public.prazos
  FOR EACH ROW EXECUTE FUNCTION public.prazos_before_write();
REVOKE ALL ON FUNCTION public.prazos_before_write() FROM PUBLIC, anon, authenticated;
COMMIT;
