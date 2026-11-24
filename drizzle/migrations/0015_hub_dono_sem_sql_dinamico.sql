CREATE OR REPLACE FUNCTION public.hub_dono(tabela text, registro uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT public.is_active_member(auth.uid()) AND CASE tabela
  WHEN 'clientes' THEN EXISTS(SELECT 1 FROM public.clientes WHERE id=registro AND proprietario_id=auth.uid())
  WHEN 'processos' THEN EXISTS(SELECT 1 FROM public.processos WHERE id=registro AND proprietario_id=auth.uid())
  WHEN 'prazos' THEN EXISTS(SELECT 1 FROM public.prazos WHERE id=registro AND proprietario_id=auth.uid())
  WHEN 'compromissos' THEN EXISTS(SELECT 1 FROM public.compromissos WHERE id=registro AND proprietario_id=auth.uid())
  WHEN 'fin_lancamentos' THEN EXISTS(SELECT 1 FROM public.fin_lancamentos WHERE id=registro AND proprietario_id=auth.uid())
  ELSE false END;
$function$;
REVOKE EXECUTE ON FUNCTION public.hub_dono(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hub_dono(text, uuid) TO authenticated, service_role;