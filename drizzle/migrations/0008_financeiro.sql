-- Bronzeado Hub: financeiro manual, em centavos inteiros.
-- Instalar apenas este SQL no mesmo banco, antes dos novos arquivos.
-- Não altera nem apaga clientes, processos ou prazos existentes.
BEGIN;
CREATE TABLE IF NOT EXISTS public.fin_lancamentos (
  id uuid PRIMARY KEY,
  descricao text NOT NULL CHECK(length(trim(descricao)) BETWEEN 1 AND 250),
  origem text NOT NULL CHECK(origem IN ('honorarios','despesa','terceiros')),
  natureza text NOT NULL CHECK(natureza IN ('receber','pagar')),
  tipo_honorario text CHECK(tipo_honorario IN ('consulta','contratual','exito','outro')),
  cliente_id uuid REFERENCES public.clientes(id) ON DELETE RESTRICT,
  processo_id uuid REFERENCES public.processos(id) ON DELETE RESTRICT,
  responsavel_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  valor_centavos bigint NOT NULL CHECK(valor_centavos BETWEEN 1 AND 1000000000000),
  data_lancamento date NOT NULL,
  observacoes text,
  numero_parcelas integer NOT NULL CHECK(numero_parcelas BETWEEN 1 AND 60),
  requisicao jsonb NOT NULL,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK((origem='honorarios' AND natureza='receber' AND tipo_honorario IS NOT NULL) OR (origem='despesa' AND natureza='pagar' AND tipo_honorario IS NULL) OR (origem='terceiros' AND tipo_honorario IS NULL)),
  CHECK(origem='despesa' OR cliente_id IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS public.fin_parcelas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lancamento_id uuid NOT NULL REFERENCES public.fin_lancamentos(id) ON DELETE RESTRICT,
  numero integer NOT NULL CHECK(numero BETWEEN 1 AND 60),
  valor_centavos bigint NOT NULL CHECK(valor_centavos BETWEEN 1 AND 1000000000000),
  vencimento date NOT NULL,
  cancelado_em timestamptz,
  cancelado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  motivo_cancelamento text,
  updated_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(lancamento_id, numero)
);
CREATE TABLE IF NOT EXISTS public.fin_movimentos (
  id uuid PRIMARY KEY,
  parcela_id uuid NOT NULL REFERENCES public.fin_parcelas(id) ON DELETE RESTRICT,
  valor_centavos bigint NOT NULL CHECK(valor_centavos BETWEEN 1 AND 1000000000000),
  data_efetiva date NOT NULL,
  observacoes text,
  estornado_em timestamptz,
  estornado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  motivo_estorno text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fin_lancamentos_processo_idx ON public.fin_lancamentos(processo_id);
CREATE INDEX IF NOT EXISTS fin_parcelas_vencimento_idx ON public.fin_parcelas(vencimento);
CREATE INDEX IF NOT EXISTS fin_movimentos_parcela_idx ON public.fin_movimentos(parcela_id);
CREATE INDEX IF NOT EXISTS fin_movimentos_data_idx ON public.fin_movimentos(data_efetiva);
ALTER TABLE public.fin_lancamentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fin_parcelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fin_movimentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fin_lancamentos,public.fin_parcelas,public.fin_movimentos FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.fin_lancamentos,public.fin_parcelas,public.fin_movimentos TO authenticated;
GRANT ALL ON public.fin_lancamentos,public.fin_parcelas,public.fin_movimentos TO service_role;
DROP POLICY IF EXISTS "Admin ativo consulta financeiro" ON public.fin_lancamentos;
CREATE POLICY "Admin ativo consulta financeiro" ON public.fin_lancamentos FOR SELECT TO authenticated
 USING(public.is_active_member(auth.uid()) AND public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admin ativo consulta parcelas" ON public.fin_parcelas;
CREATE POLICY "Admin ativo consulta parcelas" ON public.fin_parcelas FOR SELECT TO authenticated
 USING(public.is_active_member(auth.uid()) AND public.has_role(auth.uid(),'admin'));
DROP POLICY IF EXISTS "Admin ativo consulta movimentos" ON public.fin_movimentos;
CREATE POLICY "Admin ativo consulta movimentos" ON public.fin_movimentos FOR SELECT TO authenticated
 USING(public.is_active_member(auth.uid()) AND public.has_role(auth.uid(),'admin'));

-- Escritas só pelas funções abaixo, com verificação explícita e transação.
CREATE OR REPLACE FUNCTION public.fin_exigir_admin() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_active_member(auth.uid()) OR NOT public.has_role(auth.uid(),'admin') THEN
   RAISE EXCEPTION 'Acesso financeiro restrito à administradora ativa' USING ERRCODE='42501';
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.fin_exigir_admin() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.fin_criar_lancamento(p_id uuid,p_dados jsonb,p_parcelas jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 existente jsonb; pedido jsonb; valor bigint; soma numeric; qtd integer; item jsonb; i integer := 0;
BEGIN
 PERFORM public.fin_exigir_admin();
 IF p_id IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
 -- Mesma chave e mesmo pedido podem ser repetidos sem duplicar após falha de conexão.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 pedido := jsonb_build_object('dados',p_dados,'parcelas',p_parcelas);
 SELECT requisicao INTO existente FROM public.fin_lancamentos WHERE id=p_id;
 IF FOUND THEN
   IF existente=pedido THEN RETURN p_id; END IF;
   RAISE EXCEPTION 'Identificador já utilizado por outro pedido' USING ERRCODE='22023';
 END IF;
 IF p_dados IS NULL OR jsonb_typeof(p_dados)<>'object' OR p_parcelas IS NULL OR jsonb_typeof(p_parcelas)<>'array' THEN
   RAISE EXCEPTION 'Dados inválidos' USING ERRCODE='22023';
 END IF;
 qtd := jsonb_array_length(p_parcelas);
 IF qtd NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Informe de 1 a 60 parcelas' USING ERRCODE='22023'; END IF;
 valor := (p_dados->>'valor_centavos')::bigint;
 soma := 0;
 FOR item IN SELECT v FROM jsonb_array_elements(p_parcelas) AS x(v) LOOP
   IF (item->>'valor_centavos') IS NULL OR (item->>'valor_centavos')::bigint<=0 OR NULLIF(item->>'vencimento','') IS NULL THEN
     RAISE EXCEPTION 'Parcela inválida' USING ERRCODE='22023';
   END IF;
   PERFORM (item->>'vencimento')::date;
   soma := soma+(item->>'valor_centavos')::bigint;
 END LOOP;
 IF valor IS NULL OR soma<>valor THEN RAISE EXCEPTION 'A soma das parcelas deve corresponder ao valor total' USING ERRCODE='22023'; END IF;
 INSERT INTO public.fin_lancamentos(id,descricao,origem,natureza,tipo_honorario,cliente_id,processo_id,responsavel_id,valor_centavos,data_lancamento,observacoes,numero_parcelas,requisicao,created_by,updated_by)
 VALUES(p_id,trim(p_dados->>'descricao'),p_dados->>'origem',p_dados->>'natureza',NULLIF(p_dados->>'tipo_honorario',''),NULLIF(p_dados->>'cliente_id','')::uuid,NULLIF(p_dados->>'processo_id','')::uuid,NULLIF(p_dados->>'responsavel_id','')::uuid,valor,(p_dados->>'data_lancamento')::date,NULLIF(trim(p_dados->>'observacoes'),''),qtd,pedido,auth.uid(),auth.uid());
 FOR item IN SELECT v FROM jsonb_array_elements(p_parcelas) AS x(v) LOOP
   i:=i+1;
   INSERT INTO public.fin_parcelas(lancamento_id,numero,valor_centavos,vencimento,updated_by)
   VALUES(p_id,i,(item->>'valor_centavos')::bigint,(item->>'vencimento')::date,auth.uid());
 END LOOP;
 RETURN p_id;
END; $$;
REVOKE ALL ON FUNCTION public.fin_criar_lancamento(uuid,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fin_criar_lancamento(uuid,jsonb,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.fin_registrar_movimento(p_id uuid,p_parcela uuid,p_valor bigint,p_data date,p_observacoes text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parcela public.fin_parcelas%ROWTYPE; anterior public.fin_movimentos%ROWTYPE; recebido bigint;
BEGIN
 PERFORM public.fin_exigir_admin();
 IF p_id IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO anterior FROM public.fin_movimentos WHERE id=p_id;
 IF FOUND THEN
   IF anterior.parcela_id=p_parcela AND anterior.valor_centavos=p_valor AND anterior.data_efetiva=p_data AND COALESCE(anterior.observacoes,'')=COALESCE(NULLIF(trim(p_observacoes),''),'') THEN RETURN p_id; END IF;
   RAISE EXCEPTION 'Identificador já utilizado por outro pagamento' USING ERRCODE='22023';
 END IF;
 SELECT * INTO parcela FROM public.fin_parcelas WHERE id=p_parcela FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Parcela indisponível' USING ERRCODE='P0002'; END IF;
 IF parcela.cancelado_em IS NOT NULL THEN RAISE EXCEPTION 'Parcela cancelada' USING ERRCODE='22023'; END IF;
 IF p_valor IS NULL OR p_valor<=0 OR p_data IS NULL OR p_data>(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
   RAISE EXCEPTION 'Informe valor positivo e uma data efetiva que não esteja no futuro' USING ERRCODE='22023';
 END IF;
 SELECT COALESCE(sum(valor_centavos),0) INTO recebido FROM public.fin_movimentos WHERE parcela_id=p_parcela AND estornado_em IS NULL;
 IF p_valor>parcela.valor_centavos-recebido THEN RAISE EXCEPTION 'Valor maior que o saldo da parcela; atualize os dados' USING ERRCODE='22003'; END IF;
 INSERT INTO public.fin_movimentos(id,parcela_id,valor_centavos,data_efetiva,observacoes,created_by)
 VALUES(p_id,p_parcela,p_valor,p_data,NULLIF(trim(p_observacoes),''),auth.uid());
 RETURN p_id;
END; $$;
REVOKE ALL ON FUNCTION public.fin_registrar_movimento(uuid,uuid,bigint,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fin_registrar_movimento(uuid,uuid,bigint,date,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fin_estornar_movimento(p_id uuid,p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parcela_id uuid;
BEGIN
 PERFORM public.fin_exigir_admin();
 IF length(trim(COALESCE(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Justifique o estorno' USING ERRCODE='22023'; END IF;
 SELECT m.parcela_id INTO parcela_id FROM public.fin_movimentos m WHERE m.id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Movimento indisponível' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM public.fin_parcelas WHERE id=parcela_id FOR UPDATE;
 UPDATE public.fin_movimentos SET estornado_em=now(),estornado_por=auth.uid(),motivo_estorno=trim(p_motivo)
 WHERE id=p_id AND estornado_em IS NULL;
END; $$;
REVOKE ALL ON FUNCTION public.fin_estornar_movimento(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fin_estornar_movimento(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fin_cancelar_saldo(p_id uuid,p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parcela public.fin_parcelas%ROWTYPE; recebido bigint;
BEGIN
 PERFORM public.fin_exigir_admin();
 IF length(trim(COALESCE(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Justifique o cancelamento' USING ERRCODE='22023'; END IF;
 SELECT * INTO parcela FROM public.fin_parcelas WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Parcela indisponível' USING ERRCODE='P0002'; END IF;
 IF parcela.cancelado_em IS NOT NULL THEN RETURN; END IF;
 SELECT COALESCE(sum(valor_centavos),0) INTO recebido FROM public.fin_movimentos WHERE parcela_id=p_id AND estornado_em IS NULL;
 IF recebido>=parcela.valor_centavos THEN RAISE EXCEPTION 'Parcela já quitada' USING ERRCODE='22023'; END IF;
 UPDATE public.fin_parcelas SET cancelado_em=now(),cancelado_por=auth.uid(),motivo_cancelamento=trim(p_motivo),updated_by=auth.uid(),updated_at=now() WHERE id=p_id;
END; $$;
REVOKE ALL ON FUNCTION public.fin_cancelar_saldo(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fin_cancelar_saldo(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.fin_alterar_vencimento(p_id uuid,p_data date) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 PERFORM public.fin_exigir_admin();
 IF p_data IS NULL THEN RAISE EXCEPTION 'Data obrigatória' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.fin_parcelas WHERE id=p_id AND cancelado_em IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Parcela indisponível ou cancelada' USING ERRCODE='P0002'; END IF;
 UPDATE public.fin_parcelas SET vencimento=p_data,updated_by=auth.uid(),updated_at=now() WHERE id=p_id;
END; $$;
REVOKE ALL ON FUNCTION public.fin_alterar_vencimento(uuid,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fin_alterar_vencimento(uuid,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.fin_editar_lancamento(p_id uuid,p_descricao text,p_observacoes text,p_responsavel uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 PERFORM public.fin_exigir_admin();
 IF length(trim(COALESCE(p_descricao,''))) NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Descrição obrigatória (até 250 caracteres)' USING ERRCODE='22023'; END IF;
 UPDATE public.fin_lancamentos SET descricao=trim(p_descricao),observacoes=NULLIF(trim(p_observacoes),''),responsavel_id=p_responsavel,updated_by=auth.uid(),updated_at=now() WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento indisponível' USING ERRCODE='P0002'; END IF;
END; $$;
REVOKE ALL ON FUNCTION public.fin_editar_lancamento(uuid,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fin_editar_lancamento(uuid,text,text,uuid) TO authenticated;
COMMIT;
