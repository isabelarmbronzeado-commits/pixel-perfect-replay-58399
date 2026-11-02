CREATE TYPE public.tipo_pessoa AS ENUM ('PF','PJ');
CREATE TYPE public.status_processo AS ENUM ('em_analise','em_andamento','suspenso','concluido','encerrado');

CREATE TABLE public.clientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo public.tipo_pessoa NOT NULL DEFAULT 'PF',
  nome text NOT NULL,
  documento text,
  email text,
  telefone text,
  endereco text,
  observacoes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX clientes_documento_uniq ON public.clientes(documento) WHERE documento IS NOT NULL;

CREATE TABLE public.processos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero text,
  titulo text NOT NULL,
  area text,
  tribunal text,
  vara text,
  parte_contraria text,
  responsavel_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status public.status_processo NOT NULL DEFAULT 'em_andamento',
  arquivado boolean NOT NULL DEFAULT false,
  valor_causa numeric(14,2),
  data_distribuicao date,
  observacoes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.processo_clientes (
  processo_id uuid NOT NULL REFERENCES public.processos(id) ON DELETE CASCADE,
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE RESTRICT,
  PRIMARY KEY (processo_id, cliente_id)
);

CREATE TABLE public.processo_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  processo_id uuid NOT NULL REFERENCES public.processos(id) ON DELETE CASCADE,
  data date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date,
  descricao text NOT NULL,
  autor_id uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.clientes, public.processos, public.processo_clientes, public.processo_historico TO authenticated;
GRANT ALL ON public.clientes, public.processos, public.processo_clientes, public.processo_historico TO service_role;

ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processo_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processo_historico ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membros acessam clientes" ON public.clientes FOR ALL TO authenticated USING (public.is_active_member(auth.uid())) WITH CHECK (public.is_active_member(auth.uid()));
CREATE POLICY "Membros acessam processos" ON public.processos FOR ALL TO authenticated USING (public.is_active_member(auth.uid())) WITH CHECK (public.is_active_member(auth.uid()));
CREATE POLICY "Membros acessam vínculos" ON public.processo_clientes FOR ALL TO authenticated USING (public.is_active_member(auth.uid())) WITH CHECK (public.is_active_member(auth.uid()));
CREATE POLICY "Membros veem histórico" ON public.processo_historico FOR SELECT TO authenticated USING (public.is_active_member(auth.uid()));
CREATE POLICY "Membros registram histórico" ON public.processo_historico FOR INSERT TO authenticated WITH CHECK (public.is_active_member(auth.uid()) AND autor_id = auth.uid());
CREATE POLICY "Autor ou admin apaga histórico" ON public.processo_historico FOR DELETE TO authenticated USING (autor_id = auth.uid() OR public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.processos_before_write() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.arquivado := NEW.status IN ('concluido','encerrado');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER processos_before_write BEFORE INSERT OR UPDATE ON public.processos FOR EACH ROW EXECUTE FUNCTION public.processos_before_write();

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER clientes_touch BEFORE UPDATE ON public.clientes FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();