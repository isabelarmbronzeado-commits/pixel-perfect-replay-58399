CREATE OR REPLACE FUNCTION public.hub_push_ainda_valido(p_id uuid, p_token uuid, p_usuario uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.hub_push_envios e
    JOIN public.agenda_push_dispositivos d ON d.id = e.dispositivo_id
    JOIN public.hub_notificacoes n ON n.id = e.notificacao_id
    LEFT JOIN public.compromissos c ON c.id = n.compromisso_id
    LEFT JOIN public.processos p ON p.id = n.processo_id
    WHERE e.id = p_id AND e.token = p_token AND NOT e.concluido
      AND d.usuario_id = p_usuario AND n.destinatario_id = p_usuario
      AND public.is_active_member(p_usuario) AND n.lida_em IS NULL
      AND (n.compromisso_id IS NULL OR (
        c.status = 'agendado' AND (
          c.proprietario_id = p_usuario
          OR p_usuario = ANY (c.participantes)
          OR EXISTS (SELECT 1 FROM public.processo_participantes pp
                     WHERE pp.processo_id = c.processo_id AND pp.usuario_id = p_usuario)
        )))
      AND (n.processo_id IS NULL OR (
        p.proprietario_id = p_usuario
        OR EXISTS (SELECT 1 FROM public.processo_participantes pp
                   WHERE pp.processo_id = p.id AND pp.usuario_id = p_usuario)
      ))
  );
$function$;

CREATE OR REPLACE FUNCTION public.fin_criar_lancamento(p_id uuid, p_dados jsonb, p_parcelas jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
 existente jsonb; pedido jsonb; valor bigint; soma numeric; qtd integer; item jsonb; i integer := 0;
 v_cliente uuid; v_processo uuid;
BEGIN
 IF NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Conta inativa' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM fin_lancamentos WHERE id=p_id) THEN PERFORM public.hub_exigir_dono('fin_lancamentos',p_id); END IF;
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
 v_cliente := NULLIF(p_dados->>'cliente_id','')::uuid;
 v_processo := NULLIF(p_dados->>'processo_id','')::uuid;
 -- Só é possível vincular processos que a pessoa pode acessar (dona ou participante).
 IF v_processo IS NOT NULL AND NOT public.hub_pode_processo(v_processo) THEN
   RAISE EXCEPTION 'Processo indisponível' USING ERRCODE='42501';
 END IF;
 -- Só é possível vincular clientes próprios ou ligados a um processo acessível.
 IF v_cliente IS NOT NULL AND NOT (
   EXISTS(SELECT 1 FROM public.clientes c WHERE c.id=v_cliente AND c.proprietario_id=auth.uid())
   OR EXISTS(SELECT 1 FROM public.processo_clientes v WHERE v.cliente_id=v_cliente AND public.hub_pode_processo(v.processo_id))
 ) THEN
   RAISE EXCEPTION 'Cliente indisponível' USING ERRCODE='42501';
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
 VALUES(p_id,trim(p_dados->>'descricao'),p_dados->>'origem',p_dados->>'natureza',NULLIF(p_dados->>'tipo_honorario',''),v_cliente,v_processo,NULLIF(p_dados->>'responsavel_id','')::uuid,valor,(p_dados->>'data_lancamento')::date,NULLIF(trim(p_dados->>'observacoes'),''),qtd,pedido,auth.uid(),auth.uid());
 FOR item IN SELECT v FROM jsonb_array_elements(p_parcelas) AS x(v) LOOP
   i:=i+1;
   INSERT INTO public.fin_parcelas(lancamento_id,numero,valor_centavos,vencimento,updated_by)
   VALUES(p_id,i,(item->>'valor_centavos')::bigint,(item->>'vencimento')::date,auth.uid());
 END LOOP;
 RETURN p_id;
END; $function$;