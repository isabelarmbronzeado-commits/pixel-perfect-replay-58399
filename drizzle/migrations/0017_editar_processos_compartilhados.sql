ALTER POLICY privado_processo_update ON public.processos USING (public.is_active_member(auth.uid()) AND (proprietario_id = auth.uid() OR public.hub_pode_processo(id)));

ALTER POLICY vinculos_insert ON public.processo_clientes WITH CHECK (public.hub_pode_processo(processo_id) AND (public.hub_pode_cliente(cliente_id) OR EXISTS (SELECT 1 FROM public.processo_clientes v WHERE v.processo_id = processo_clientes.processo_id AND v.cliente_id = processo_clientes.cliente_id)));
ALTER POLICY vinculos_delete ON public.processo_clientes USING (public.hub_pode_processo(processo_id));

ALTER POLICY historico_insert ON public.processo_historico WITH CHECK (public.hub_pode_processo(processo_id) AND autor_id = auth.uid());

ALTER POLICY processo_documentos_insert ON public.processo_documentos WITH CHECK (public.hub_pode_processo(processo_id) AND enviado_por = auth.uid() AND split_part(storage_path, '/', 1) = processo_id::text AND EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'documentos' AND o.name = processo_documentos.storage_path AND o.owner_id = auth.uid()::text));
ALTER POLICY processo_documentos_delete ON public.processo_documentos USING ((public.hub_dono('processos', processo_id) OR (enviado_por = auth.uid() AND public.hub_pode_processo(processo_id))) AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'documentos' AND o.name = processo_documentos.storage_path));

CREATE OR REPLACE FUNCTION public.hub_pode_arquivo(bucket text, caminho text, escrita boolean)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
 SELECT public.is_active_member(auth.uid()) AND CASE
 WHEN bucket='fotos-perfil' THEN split_part(caminho,'/',1)=auth.uid()::text
 WHEN bucket='documentos-clientes' THEN EXISTS(SELECT 1 FROM clientes c WHERE c.id::text=split_part(caminho,'/',1) AND public.hub_pode_cliente(c.id))
 WHEN bucket='documentos' THEN EXISTS(SELECT 1 FROM processos p WHERE p.id::text=split_part(caminho,'/',1) AND public.hub_pode_processo(p.id))
 ELSE false END;
$function$;

ALTER POLICY hub_storage_delete ON storage.objects USING (public.hub_pode_arquivo(bucket_id, name, true) AND (
  (bucket_id NOT IN ('documentos-clientes','documentos')) OR owner_id = auth.uid()::text
  OR (bucket_id = 'documentos-clientes' AND EXISTS (SELECT 1 FROM public.clientes c WHERE c.id::text = split_part(objects.name, '/', 1) AND c.proprietario_id = auth.uid()))
  OR (bucket_id = 'documentos' AND EXISTS (SELECT 1 FROM public.processos p WHERE p.id::text = split_part(objects.name, '/', 1) AND p.proprietario_id = auth.uid()))));

CREATE OR REPLACE FUNCTION public.hub_guard_proprietario()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE j jsonb:=to_jsonb(NEW); proc uuid:=nullif(j->>'processo_id','')::uuid; cli uuid:=nullif(j->>'cliente_id','')::uuid;
BEGIN
 IF NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Conta inativa' USING ERRCODE='42501'; END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.proprietario_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Proprietário inválido' USING ERRCODE='42501'; END IF;
 ELSE
   -- Clientes e processos compartilhados podem ser editados por quem os recebeu; a dona nunca muda.
   IF NEW.proprietario_id IS DISTINCT FROM OLD.proprietario_id OR NEW.id IS DISTINCT FROM OLD.id
      OR NOT (OLD.proprietario_id = auth.uid()
        OR (TG_TABLE_NAME='clientes' AND public.hub_pode_cliente(OLD.id))
        OR (TG_TABLE_NAME='processos' AND public.hub_pode_processo(OLD.id))) THEN
     RAISE EXCEPTION 'Sem permissão para alterar este registro' USING ERRCODE='42501'; END IF;
 END IF;
 IF proc IS NOT NULL AND NOT public.hub_dono('processos',proc) THEN RAISE EXCEPTION 'Processo indisponível para edição' USING ERRCODE='42501'; END IF;
 IF cli IS NOT NULL AND NOT public.hub_pode_cliente(cli) THEN RAISE EXCEPTION 'Cliente indisponível para edição' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='compromissos' AND nullif(j->>'prazo_id','') IS NOT NULL AND NOT public.hub_dono('prazos',(j->>'prazo_id')::uuid) THEN RAISE EXCEPTION 'Prazo indisponível' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='compromissos' AND TG_OP='UPDATE' AND NOT public.hub_google_permitido() AND EXISTS(SELECT 1 FROM agenda_google_vinculos v WHERE v.compromisso_id=OLD.id) THEN
   RAISE EXCEPTION 'Compromisso Google exige sincronização pela proprietária' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.salvar_processo_compartilhado(p_id uuid, p_dados jsonb, p_clientes uuid[], p_participantes uuid[])
 RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE
  registro uuid; u uuid; dono boolean := true;
  participantes uuid[] := coalesce(p_participantes, ARRAY[]::uuid[]);
BEGIN
  IF p_id IS NOT NULL THEN
    IF NOT public.hub_pode_processo(p_id) THEN
      RAISE EXCEPTION 'Registro indisponível ou acesso somente para consulta' USING ERRCODE='42501';
    END IF;
    dono := public.hub_dono('processos', p_id);
  END IF;
  IF dono THEN
    IF cardinality(participantes) > 100 THEN RAISE EXCEPTION 'Participantes demais'; END IF;
    FOREACH u IN ARRAY participantes LOOP
      IF u IS NULL OR u = auth.uid() OR NOT public.is_active_member(u) THEN
        RAISE EXCEPTION 'Participante inválido' USING ERRCODE = '22023';
      END IF;
    END LOOP;
  END IF;
  registro := public.salvar_processo_hub(p_id, p_dados, p_clientes);
  -- Somente a dona altera com quem o processo é compartilhado.
  IF dono THEN
    DELETE FROM public.processo_participantes
      WHERE processo_id = registro AND NOT (usuario_id = ANY(participantes));
    INSERT INTO public.processo_participantes (processo_id, usuario_id)
      SELECT registro, id FROM unnest(participantes) AS participante(id)
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN registro;
END;
$function$;