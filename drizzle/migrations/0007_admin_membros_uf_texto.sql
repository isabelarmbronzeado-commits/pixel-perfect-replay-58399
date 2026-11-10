-- Ajuste da funcao de listagem: oab_uf e char(2) na tabela, mas a API espera texto.
-- O retorno passa a lancar o valor como texto, sem mudar a coluna.

CREATE OR REPLACE FUNCTION public.hub_admin_membros()
RETURNS TABLE(id uuid, email text, nome_completo text, oab_numero text, oab_uf text,
              telefone text, ativo boolean, papel public.app_role)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Somente a administradora ve a equipe completa' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT p.id, p.email, p.nome_completo, p.oab_numero, p.oab_uf::text, p.telefone, p.ativo,
         (SELECT r.role FROM public.user_roles r WHERE r.user_id = p.id ORDER BY r.role LIMIT 1)
  FROM public.profiles p
  ORDER BY (p.nome_completo = ''), p.nome_completo, p.id;
END $$;

REVOKE ALL ON FUNCTION public.hub_admin_membros() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_admin_membros() TO authenticated, service_role;