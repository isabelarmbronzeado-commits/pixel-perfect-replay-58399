-- Aplicar uma vez no banco do projeto. A função mantém as permissões do usuário.
-- Processo e vínculos são gravados na mesma transação: qualquer falha desfaz tudo.
CREATE OR REPLACE FUNCTION public.salvar_processo_hub(
  p_id uuid,
  p_dados jsonb,
  p_clientes uuid[]
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_id uuid;
  v_status public.status_processo;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_active_member(auth.uid()) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(trim(p_dados->>'titulo'), '') IS NULL THEN
    RAISE EXCEPTION 'Título obrigatório' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(cardinality(p_clientes), 0) = 0 OR array_position(p_clientes, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Selecione ao menos um cliente' USING ERRCODE = '22023';
  END IF;
  v_status := (p_dados->>'status')::public.status_processo;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Status obrigatório' USING ERRCODE = '22023';
  END IF;
  IF NULLIF(p_dados->>'valor_causa', '')::numeric < 0 THEN
    RAISE EXCEPTION 'Valor inválido' USING ERRCODE = '22023';
  END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.processos(titulo) VALUES (trim(p_dados->>'titulo')) RETURNING id INTO v_id;
  ELSE
    SELECT id INTO v_id FROM public.processos WHERE id = p_id FOR UPDATE;
    IF v_id IS NULL THEN
      RAISE EXCEPTION 'Processo indisponível' USING ERRCODE = 'P0002';
    END IF;
  END IF;
  UPDATE public.processos SET
    titulo = trim(p_dados->>'titulo'),
    numero = NULLIF(trim(p_dados->>'numero'), ''),
    area = NULLIF(trim(p_dados->>'area'), ''),
    tribunal = NULLIF(trim(p_dados->>'tribunal'), ''),
    vara = NULLIF(trim(p_dados->>'vara'), ''),
    parte_contraria = NULLIF(trim(p_dados->>'parte_contraria'), ''),
    responsavel_id = NULLIF(p_dados->>'responsavel_id', '')::uuid,
    status = v_status,
    arquivado = v_status IN ('concluido', 'encerrado'),
    data_distribuicao = NULLIF(p_dados->>'data_distribuicao', '')::date,
    valor_causa = NULLIF(p_dados->>'valor_causa', '')::numeric,
    observacoes = NULLIF(trim(p_dados->>'observacoes'), '')
  WHERE id = v_id;
  DELETE FROM public.processo_clientes WHERE processo_id = v_id AND NOT (cliente_id = ANY(p_clientes));
  INSERT INTO public.processo_clientes(processo_id, cliente_id)
    SELECT v_id, cliente FROM (SELECT DISTINCT unnest(p_clientes) AS cliente) selecionados
    ON CONFLICT DO NOTHING;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.salvar_processo_hub(uuid, jsonb, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_processo_hub(uuid, jsonb, uuid[]) TO authenticated;
