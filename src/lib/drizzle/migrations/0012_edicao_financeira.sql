-- Edição transacional de valores/datas, preservando parcelas, movimentos e autoria.
BEGIN;
CREATE TABLE IF NOT EXISTS public.fin_edicoes (
 operacao_id uuid PRIMARY KEY,
 lancamento_id uuid NOT NULL REFERENCES public.fin_lancamentos(id) ON DELETE RESTRICT,
 pedido jsonb NOT NULL, antes jsonb NOT NULL, depois jsonb NOT NULL,
 autor uuid NOT NULL, criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.fin_edicoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.fin_edicoes FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.fin_edicoes TO authenticated;
GRANT ALL ON public.fin_edicoes TO service_role;
DROP POLICY IF EXISTS "Admin ativo consulta edicoes financeiras" ON public.fin_edicoes;
CREATE POLICY "Admin ativo consulta edicoes financeiras" ON public.fin_edicoes FOR SELECT TO authenticated USING(public.is_active_member(auth.uid()) AND public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.fin_atualizar_lancamento(p_operacao uuid,p_id uuid,p_versao timestamptz,p_dados jsonb,p_parcelas jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
 l public.fin_lancamentos%ROWTYPE; p public.fin_parcelas%ROWTYPE;
 item jsonb; pedido jsonb; anterior jsonb; antes jsonb; depois jsonb;
 novo_valor bigint; nova_data date; recebido bigint; total numeric:=0; quantidade integer; original_parcelas jsonb;
BEGIN
 PERFORM public.fin_exigir_admin();
 IF p_operacao IS NULL OR p_id IS NULL OR p_versao IS NULL THEN RAISE EXCEPTION 'Identificação e versão obrigatórias' USING ERRCODE='22023'; END IF;
 IF p_dados IS NULL OR jsonb_typeof(p_dados)<>'object' OR p_parcelas IS NULL OR jsonb_typeof(p_parcelas)<>'array' THEN RAISE EXCEPTION 'Dados inválidos' USING ERRCODE='22023'; END IF;
 pedido:=jsonb_build_object('id',p_id,'versao',p_versao,'dados',p_dados,'parcelas',p_parcelas);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_operacao::text,12));
 SELECT e.pedido INTO anterior FROM public.fin_edicoes e WHERE e.operacao_id=p_operacao;
 IF FOUND THEN
  IF anterior=pedido THEN RETURN; END IF;
  RAISE EXCEPTION 'Esta alteração já foi confirmada com outros dados. Feche e reabra o registro.' USING ERRCODE='40001';
 END IF;
 SELECT * INTO l FROM public.fin_lancamentos WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento indisponível' USING ERRCODE='P0002'; END IF;
 IF l.updated_at IS DISTINCT FROM p_versao THEN RAISE EXCEPTION 'O lançamento mudou. Feche e reabra para editar a versão atual.' USING ERRCODE='40001'; END IF;
 IF length(trim(coalesce(p_dados->>'descricao',''))) NOT BETWEEN 1 AND 250 OR nullif(p_dados->>'data_lancamento','') IS NULL OR (p_dados->>'data_lancamento') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Descrição e data do lançamento obrigatórias' USING ERRCODE='22023'; END IF;
 IF length(coalesce(p_dados->>'observacoes',''))>10000 THEN RAISE EXCEPTION 'Observações muito longas' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.fin_parcelas WHERE lancamento_id=p_id ORDER BY id FOR UPDATE;
 SELECT count(*),jsonb_agg(to_jsonb(fp) ORDER BY numero) INTO quantidade,original_parcelas FROM public.fin_parcelas fp WHERE lancamento_id=p_id;
 IF quantidade<>jsonb_array_length(p_parcelas) OR quantidade NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Mantenha todas as parcelas deste lançamento' USING ERRCODE='22023'; END IF;
 IF (SELECT count(DISTINCT (x->>'id')::uuid) FROM jsonb_array_elements(p_parcelas) x)<>quantidade OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_parcelas) x WHERE NOT EXISTS(SELECT 1 FROM public.fin_parcelas fp WHERE fp.id=(x->>'id')::uuid AND fp.lancamento_id=p_id)) THEN RAISE EXCEPTION 'Parcelas incompatíveis com este lançamento' USING ERRCODE='22023'; END IF;
 antes:=jsonb_build_object('lancamento',to_jsonb(l),'parcelas',original_parcelas);
 FOR p IN SELECT * FROM public.fin_parcelas WHERE lancamento_id=p_id ORDER BY id LOOP
  SELECT x INTO item FROM jsonb_array_elements(p_parcelas) x WHERE (x->>'id')::uuid=p.id;
  IF (item->>'versao')::timestamptz IS DISTINCT FROM p.updated_at THEN RAISE EXCEPTION 'Uma parcela mudou. Feche e reabra o lançamento.' USING ERRCODE='40001'; END IF;
  IF coalesce(item->>'vencimento','') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Vencimento inválido' USING ERRCODE='22023'; END IF;
  novo_valor:=(item->>'valor_centavos')::bigint; nova_data:=(item->>'vencimento')::date;
  IF novo_valor IS NULL OR novo_valor NOT BETWEEN 1 AND 1000000000000 OR nova_data IS NULL THEN RAISE EXCEPTION 'Informe valor positivo e vencimento válido em cada parcela' USING ERRCODE='22023'; END IF;
  SELECT coalesce(sum(valor_centavos),0) INTO recebido FROM public.fin_movimentos WHERE parcela_id=p.id AND estornado_em IS NULL;
  IF (item->>'recebido_centavos')::bigint IS DISTINCT FROM recebido THEN RAISE EXCEPTION 'Os pagamentos desta parcela mudaram. Feche e reabra o lançamento.' USING ERRCODE='40001'; END IF;
  IF novo_valor<recebido THEN RAISE EXCEPTION 'O novo valor não pode ser menor que o valor já recebido ou pago' USING ERRCODE='22003'; END IF;
  IF p.cancelado_em IS NOT NULL AND (novo_valor<>p.valor_centavos OR nova_data<>p.vencimento) THEN RAISE EXCEPTION 'Parcelas canceladas ficam preservadas' USING ERRCODE='22023'; END IF;
  total:=total+novo_valor;
  IF novo_valor<>p.valor_centavos OR nova_data<>p.vencimento THEN UPDATE public.fin_parcelas SET valor_centavos=novo_valor,vencimento=nova_data,updated_by=auth.uid(),updated_at=now() WHERE id=p.id; END IF;
 END LOOP;
 IF total NOT BETWEEN 1 AND 1000000000000 THEN RAISE EXCEPTION 'Valor total fora do limite permitido' USING ERRCODE='22003'; END IF;
 UPDATE public.fin_lancamentos SET descricao=trim(p_dados->>'descricao'),observacoes=nullif(trim(p_dados->>'observacoes'),''),responsavel_id=nullif(p_dados->>'responsavel_id','')::uuid,data_lancamento=(p_dados->>'data_lancamento')::date,valor_centavos=total::bigint,updated_by=auth.uid(),updated_at=now() WHERE id=p_id;
 SELECT jsonb_build_object('lancamento',to_jsonb(fl),'parcelas',(SELECT jsonb_agg(to_jsonb(fp) ORDER BY numero) FROM public.fin_parcelas fp WHERE fp.lancamento_id=p_id)) INTO depois FROM public.fin_lancamentos fl WHERE fl.id=p_id;
 INSERT INTO public.fin_edicoes(operacao_id,lancamento_id,pedido,antes,depois,autor) VALUES(p_operacao,p_id,pedido,antes,depois,auth.uid());
END;$$;
REVOKE ALL ON FUNCTION public.fin_atualizar_lancamento(uuid,uuid,timestamptz,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fin_atualizar_lancamento(uuid,uuid,timestamptz,jsonb,jsonb) TO authenticated;
COMMIT;
