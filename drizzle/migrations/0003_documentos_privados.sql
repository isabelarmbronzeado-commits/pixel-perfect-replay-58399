DROP POLICY IF EXISTS "Membros veem fotos" ON storage.objects;
CREATE POLICY "Membros veem fotos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'fotos-perfil' AND public.is_active_member(auth.uid()));

CREATE POLICY "Membros veem documentos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'documentos' AND public.is_active_member(auth.uid()));
CREATE POLICY "Membros enviam documentos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documentos' AND public.is_active_member(auth.uid()));
CREATE POLICY "Membros atualizam documentos" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'documentos' AND public.is_active_member(auth.uid()));
CREATE POLICY "Admin remove documentos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'documentos' AND public.has_role(auth.uid(), 'admin'));

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_active_member(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_active_member(uuid) TO authenticated, service_role;