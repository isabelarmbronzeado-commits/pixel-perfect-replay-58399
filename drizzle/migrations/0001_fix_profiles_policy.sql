CREATE OR REPLACE FUNCTION public.is_active_member(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND ativo)
$$;
DROP POLICY "Membros veem perfis" ON public.profiles;
CREATE POLICY "Membros veem perfis" ON public.profiles FOR SELECT TO authenticated
  USING (public.is_active_member(auth.uid()));