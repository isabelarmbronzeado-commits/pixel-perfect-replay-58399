-- Compartilhamento de clientes entre perfis do escritório.
CREATE TABLE public.cliente_participantes (
  cliente_id uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cliente_id, usuario_id)
);
CREATE INDEX cliente_participantes_usuario_idx ON public.cliente_participantes(usuario_id);
GRANT SELECT, INSERT, DELETE ON public.cliente_participantes TO authenticated;
GRANT ALL ON public.cliente_participantes TO service_role;
ALTER TABLE public.cliente_participantes ENABLE ROW LEVEL SECURITY;

-- Dona ou pessoa com quem o cliente foi compartilhado (conta ativa).
CREATE OR REPLACE FUNCTION public.hub_pode_cliente(registro uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT public.is_active_member(auth.uid()) AND EXISTS(SELECT 1 FROM clientes c WHERE c.id=registro AND
 (c.proprietario_id=auth.uid() OR EXISTS(SELECT 1 FROM cliente_participantes v WHERE v.cliente_id=c.id AND v.usuario_id=auth.uid())));
$function$;
REVOKE EXECUTE ON FUNCTION public.hub_pode_cliente(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hub_pode_cliente(uuid) TO authenticated, service_role;

CREATE POLICY cliente_participantes_select ON public.cliente_participantes FOR SELECT TO authenticated
  USING (public.hub_pode_cliente(cliente_id));
CREATE POLICY cliente_participantes_insert ON public.cliente_participantes FOR INSERT TO authenticated
  WITH CHECK (public.hub_dono('clientes', cliente_id) AND public.is_active_member(usuario_id) AND usuario_id <> auth.uid());
CREATE POLICY cliente_participantes_delete ON public.cliente_participantes FOR DELETE TO authenticated
  USING (public.hub_dono('clientes', cliente_id));

-- Clientes: compartilhados podem ver e editar; criar e excluir continuam com a dona.
DROP POLICY privado_cliente_select ON public.clientes;
CREATE POLICY privado_cliente_select ON public.clientes FOR SELECT TO authenticated
  USING (public.hub_pode_cliente(id));
DROP POLICY privado_cliente_update ON public.clientes;
CREATE POLICY privado_cliente_update ON public.clientes FOR UPDATE TO authenticated
  USING (public.hub_pode_cliente(id)) WITH CHECK (public.hub_pode_cliente(id));

-- Ligar cliente compartilhado aos próprios processos.
DROP POLICY vinculos_insert ON public.processo_clientes;
CREATE POLICY vinculos_insert ON public.processo_clientes FOR INSERT TO authenticated
  WITH CHECK (public.hub_dono('processos', processo_id) AND public.hub_pode_cliente(cliente_id));

-- Documentos do cliente: compartilhados veem e enviam; excluem só os que enviaram (a dona exclui todos).
DROP POLICY cliente_documentos_select ON public.cliente_documentos;
CREATE POLICY cliente_documentos_select ON public.cliente_documentos FOR SELECT TO authenticated
  USING (public.hub_pode_cliente(cliente_id));
DROP POLICY cliente_documentos_insert ON public.cliente_documentos;
CREATE POLICY cliente_documentos_insert ON public.cliente_documentos FOR INSERT TO authenticated
  WITH CHECK (public.hub_pode_cliente(cliente_id) AND enviado_por = auth.uid() AND EXISTS (
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id = 'documentos-clientes' AND o.name = cliente_documentos.storage_path
      AND o.owner_id = auth.uid()::text AND (o.metadata ->> 'size')::bigint = cliente_documentos.tamanho));
DROP POLICY cliente_documentos_delete ON public.cliente_documentos;
CREATE POLICY cliente_documentos_delete ON public.cliente_documentos FOR DELETE TO authenticated
  USING ((public.hub_dono('clientes', cliente_id) OR (enviado_por = auth.uid() AND public.hub_pode_cliente(cliente_id)))
    AND NOT EXISTS (SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'documentos-clientes' AND o.name = cliente_documentos.storage_path));

CREATE OR REPLACE FUNCTION public.hub_pode_arquivo(bucket text, caminho text, escrita boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT public.is_active_member(auth.uid()) AND CASE
 WHEN bucket='fotos-perfil' THEN split_part(caminho,'/',1)=auth.uid()::text
 WHEN bucket='documentos-clientes' THEN EXISTS(SELECT 1 FROM clientes c WHERE c.id::text=split_part(caminho,'/',1) AND public.hub_pode_cliente(c.id))
 WHEN bucket='documentos' THEN EXISTS(SELECT 1 FROM processos p WHERE p.id::text=split_part(caminho,'/',1)
   AND CASE WHEN escrita THEN p.proprietario_id=auth.uid() ELSE public.hub_pode_processo(p.id) END)
 ELSE false END;
$function$;

DROP POLICY hub_storage_delete ON storage.objects;
CREATE POLICY hub_storage_delete ON storage.objects FOR DELETE TO authenticated
  USING (public.hub_pode_arquivo(bucket_id, name, true) AND (
    bucket_id <> 'documentos-clientes' OR owner_id = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.clientes c WHERE c.id::text = split_part(name, '/', 1) AND c.proprietario_id = auth.uid())));

CREATE OR REPLACE FUNCTION public.hub_guard_proprietario()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE j jsonb:=to_jsonb(NEW); proc uuid:=nullif(j->>'processo_id','')::uuid; cli uuid:=nullif(j->>'cliente_id','')::uuid;
BEGIN
 IF NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Conta inativa' USING ERRCODE='42501'; END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.proprietario_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Proprietário inválido' USING ERRCODE='42501'; END IF;
 ELSE
   -- Clientes compartilhados podem ser editados por quem os recebeu; a dona nunca muda.
   IF NEW.proprietario_id IS DISTINCT FROM OLD.proprietario_id OR NEW.id IS DISTINCT FROM OLD.id
      OR NOT (OLD.proprietario_id = auth.uid() OR (TG_TABLE_NAME='clientes' AND public.hub_pode_cliente(OLD.id))) THEN
     RAISE EXCEPTION 'Sem permissão para alterar este registro' USING ERRCODE='42501'; END IF;
 END IF;
 IF proc IS NOT NULL AND NOT public.hub_dono('processos',proc) THEN RAISE EXCEPTION 'Processo indisponível para edição' USING ERRCODE='42501'; END IF;
 IF cli IS NOT NULL AND NOT public.hub_pode_cliente(cli) THEN RAISE EXCEPTION 'Cliente indisponível para edição' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='compromissos' AND nullif(j->>'prazo_id','') IS NOT NULL AND NOT public.hub_dono('prazos',(j->>'prazo_id')::uuid) THEN RAISE EXCEPTION 'Prazo indisponível' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='compromissos' AND TG_OP='UPDATE' AND NOT public.hub_google_permitido() AND EXISTS(SELECT 1 FROM agenda_google_vinculos v WHERE v.compromisso_id=OLD.id) THEN
   RAISE EXCEPTION 'Compromisso Google exige sincronização pela proprietária' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $function$;

-- Somente a dona define com quem o cliente é compartilhado.
CREATE OR REPLACE FUNCTION public.hub_definir_participantes_cliente(p_cliente uuid, p_participantes uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE u uuid; lista uuid[] := coalesce(p_participantes, ARRAY[]::uuid[]);
BEGIN
  PERFORM public.hub_exigir_dono('clientes', p_cliente);
  IF cardinality(lista) > 100 THEN RAISE EXCEPTION 'Participantes demais' USING ERRCODE='22023'; END IF;
  FOREACH u IN ARRAY lista LOOP
    IF u IS NULL OR u = auth.uid() OR NOT public.is_active_member(u) THEN
      RAISE EXCEPTION 'Participante inválido' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  DELETE FROM public.cliente_participantes WHERE cliente_id = p_cliente AND NOT (usuario_id = ANY(lista));
  INSERT INTO public.cliente_participantes (cliente_id, usuario_id)
    SELECT p_cliente, id FROM (SELECT DISTINCT unnest(lista) AS id) s
    ON CONFLICT DO NOTHING;
END $function$;
REVOKE EXECUTE ON FUNCTION public.hub_definir_participantes_cliente(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hub_definir_participantes_cliente(uuid, uuid[]) TO authenticated;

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
 -- Só é possível vincular clientes próprios, compartilhados ou ligados a um processo acessível.
 IF v_cliente IS NOT NULL AND NOT (
   public.hub_pode_cliente(v_cliente)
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