-- Cadastro de membros pela administradora.
-- O cadastro publico continua desligado: a conta nasce no painel de usuarios do backend
-- (gatilho handle_new_user cria o perfil vazio e o papel advogado). Esta etapa so permite que
-- a administradora complete nome, OAB e telefone de quem ainda nao preencheu o proprio perfil.
-- E-mail, papel e situacao (ativo) nao sao tocados por estas funcoes.

CREATE OR REPLACE FUNCTION public.hub_admin_membros()
RETURNS TABLE(id uuid, email text, nome_completo text, oab_numero text, oab_uf text,
              telefone text, ativo boolean, papel public.app_role)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Somente a administradora ve a equipe completa' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT p.id, p.email, p.nome_completo, p.oab_numero, p.oab_uf, p.telefone, p.ativo,
         (SELECT r.role FROM public.user_roles r WHERE r.user_id = p.id ORDER BY r.role LIMIT 1)
  FROM public.profiles p
  ORDER BY (p.nome_completo = ''), p.nome_completo, p.id;
END $$;

CREATE OR REPLACE FUNCTION public.hub_admin_completar_perfil(
  p_usuario uuid, p_nome text, p_oab_numero text, p_oab_uf text, p_telefone text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  nome text := trim(coalesce(p_nome, ''));
  uf   text := nullif(upper(trim(coalesce(p_oab_uf, ''))), '');
  num  text := nullif(trim(coalesce(p_oab_numero, '')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Somente a administradora cadastra membros' USING ERRCODE = '42501';
  END IF;
  IF nome = '' THEN
    RAISE EXCEPTION 'Informe o nome completo' USING ERRCODE = '22023';
  END IF;
  IF uf IS NOT NULL AND uf !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'UF deve ter 2 letras' USING ERRCODE = '22023';
  END IF;
  UPDATE public.profiles
     SET nome_completo = nome,
         oab_numero    = num,
         oab_uf        = uf,
         telefone      = nullif(trim(coalesce(p_telefone, '')), '')
   WHERE id = p_usuario;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Perfil nao encontrado' USING ERRCODE = '22023';
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.hub_admin_membros() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hub_admin_completar_perfil(uuid, text, text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hub_admin_membros() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hub_admin_completar_perfil(uuid, text, text, text, text)
  TO authenticated, service_role;