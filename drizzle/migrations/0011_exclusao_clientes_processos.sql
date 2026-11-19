CREATE POLICY clientes_delete ON public.clientes FOR DELETE TO authenticated
  USING (public.hub_dono('clientes', id));
CREATE POLICY processos_delete ON public.processos FOR DELETE TO authenticated
  USING (public.hub_dono('processos', id));

CREATE OR REPLACE FUNCTION public.hub_impedimentos_exclusao(p_tabela text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF p_tabela NOT IN ('clientes','processos') OR NOT public.hub_dono(p_tabela, p_id) THEN
    RAISE EXCEPTION 'Registro indisponível ou acesso somente para consulta' USING ERRCODE = '42501';
  END IF;
  IF p_tabela = 'clientes' THEN
    RETURN jsonb_build_object(
      'processos', (SELECT count(*) FROM processo_clientes WHERE cliente_id = p_id),
      'compromissos', (SELECT count(*) FROM compromissos WHERE cliente_id = p_id),
      'lancamentos', (SELECT count(*) FROM fin_lancamentos WHERE cliente_id = p_id),
      'documentos', (SELECT count(*) FROM cliente_documentos WHERE cliente_id = p_id));
  END IF;
  RETURN jsonb_build_object(
    'prazos', (SELECT count(*) FROM prazos WHERE processo_id = p_id),
    'compromissos', (SELECT count(*) FROM compromissos WHERE processo_id = p_id),
    'lancamentos', (SELECT count(*) FROM fin_lancamentos WHERE processo_id = p_id),
    'documentos', (SELECT count(*) FROM processo_documentos WHERE processo_id = p_id));
END $function$;

REVOKE ALL ON FUNCTION public.hub_impedimentos_exclusao(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hub_impedimentos_exclusao(text, uuid) TO authenticated;