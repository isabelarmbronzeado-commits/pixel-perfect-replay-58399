BEGIN;
-- Instalar antes de criar outras contas. Reaplicação preserva a proprietária inicial.
CREATE TABLE IF NOT EXISTS public.hub_config_privada (
 id boolean PRIMARY KEY DEFAULT true CHECK(id), google_proprietario uuid NOT NULL REFERENCES public.profiles(id)
);
DO $$ DECLARE dono uuid; BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.hub_config_privada) THEN
   IF (SELECT count(*) FROM public.profiles) <> 1 THEN
     RAISE EXCEPTION 'Instale antes de criar outras contas. Mais de um perfil encontrado: distribuição dos dados exige revisão.';
   END IF;
   SELECT id INTO dono FROM public.profiles WHERE ativo AND public.has_role(id,'admin');
   IF dono IS NULL THEN RAISE EXCEPTION 'Administradora inicial ativa não encontrada'; END IF;
   INSERT INTO public.hub_config_privada VALUES(true,dono);
 END IF;
END $$;
ALTER TABLE public.hub_config_privada ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hub_config_privada FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.hub_config_privada TO service_role;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['clientes','processos','prazos','compromissos','fin_lancamentos'] LOOP
   EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS proprietario_id uuid REFERENCES public.profiles(id)',t);
   EXECUTE format('UPDATE public.%I SET proprietario_id=(SELECT google_proprietario FROM public.hub_config_privada) WHERE proprietario_id IS NULL',t);
   EXECUTE format('ALTER TABLE public.%I ALTER COLUMN proprietario_id SET DEFAULT auth.uid(), ALTER COLUMN proprietario_id SET NOT NULL',t);
   EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I(proprietario_id)',t||'_proprietario_idx',t);
 END LOOP;
END $$;
CREATE TABLE IF NOT EXISTS public.processo_participantes (
 processo_id uuid NOT NULL REFERENCES public.processos(id) ON DELETE CASCADE,
 usuario_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 PRIMARY KEY(processo_id,usuario_id)
);
CREATE INDEX IF NOT EXISTS processo_participantes_usuario_idx ON public.processo_participantes(usuario_id,processo_id);
ALTER TABLE public.processo_participantes ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,DELETE ON public.processo_participantes TO authenticated;
GRANT ALL ON public.processo_participantes TO service_role;

-- Helpers vinculados SEMPRE ao usuário autenticado, sem argumento de identidade.
CREATE OR REPLACE FUNCTION public.hub_dono(tabela text, registro uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE permitido boolean;
BEGIN
 IF NOT public.is_active_member(auth.uid()) OR tabela NOT IN ('clientes','processos','prazos','compromissos','fin_lancamentos') THEN RETURN false; END IF;
 EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I WHERE id=$1 AND proprietario_id=$2)',tabela) INTO permitido USING registro,auth.uid();
 RETURN permitido;
END $$;
CREATE OR REPLACE FUNCTION public.hub_pode_processo(registro uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_active_member(auth.uid()) AND EXISTS(SELECT 1 FROM processos p WHERE p.id=registro AND
 (p.proprietario_id=auth.uid() OR EXISTS(SELECT 1 FROM processo_participantes v WHERE v.processo_id=p.id AND v.usuario_id=auth.uid())));
$$;
CREATE OR REPLACE FUNCTION public.hub_google_permitido() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_active_member(auth.uid()) AND EXISTS(SELECT 1 FROM hub_config_privada WHERE google_proprietario=auth.uid());
$$;
CREATE OR REPLACE FUNCTION public.hub_pode_financeiro(registro uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_active_member(auth.uid()) AND EXISTS(SELECT 1 FROM fin_lancamentos l WHERE l.id=registro AND
 (l.proprietario_id=auth.uid() OR public.hub_pode_processo(l.processo_id)));
$$;
CREATE OR REPLACE FUNCTION public.hub_exigir_dono(tabela text,registro uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.hub_dono(tabela,registro) THEN RAISE EXCEPTION 'Registro indisponível ou acesso somente para consulta' USING ERRCODE='42501'; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.hub_exigir_google() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NOT public.hub_google_permitido() THEN RAISE EXCEPTION 'Conexão Google exclusiva da proprietária' USING ERRCODE='42501'; END IF;
END $$;

-- Nenhuma política antiga de acesso amplo pode continuar combinando permissões.
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT schemaname,tablename,policyname FROM pg_policies WHERE schemaname='public' AND tablename=ANY(ARRAY[
 'clientes','processos','processo_clientes','processo_historico','processo_documentos','cliente_documentos',
 'prazos','compromissos','fin_lancamentos','fin_parcelas','fin_movimentos','fin_edicoes','agenda_google_vinculos','google_evento_observacoes','processo_participantes']) LOOP
 EXECUTE format('DROP POLICY %I ON %I.%I',r.policyname,r.schemaname,r.tablename);
 END LOOP;
END $$;
CREATE POLICY privado_cliente_select ON clientes FOR SELECT TO authenticated USING(public.is_active_member(auth.uid()) AND proprietario_id=auth.uid());
CREATE POLICY privado_cliente_insert ON clientes FOR INSERT TO authenticated WITH CHECK(public.is_active_member(auth.uid()) AND proprietario_id=auth.uid());
CREATE POLICY privado_cliente_update ON clientes FOR UPDATE TO authenticated USING(public.hub_dono('clientes',id)) WITH CHECK(proprietario_id=auth.uid());
-- Não oferecer exclusão de clientes com documentos/dados relacionados.
CREATE POLICY privado_processo_select ON processos FOR SELECT TO authenticated USING(public.is_active_member(auth.uid()) AND (proprietario_id=auth.uid() OR public.hub_pode_processo(id)));
CREATE POLICY privado_processo_insert ON processos FOR INSERT TO authenticated WITH CHECK(public.is_active_member(auth.uid()) AND proprietario_id=auth.uid());
CREATE POLICY privado_processo_update ON processos FOR UPDATE TO authenticated USING(public.hub_dono('processos',id)) WITH CHECK(proprietario_id=auth.uid());
CREATE POLICY participantes_select ON processo_participantes FOR SELECT TO authenticated USING(public.hub_pode_processo(processo_id));
CREATE POLICY participantes_insert ON processo_participantes FOR INSERT TO authenticated WITH CHECK(public.hub_dono('processos',processo_id) AND public.is_active_member(usuario_id) AND usuario_id<>auth.uid());
CREATE POLICY participantes_delete ON processo_participantes FOR DELETE TO authenticated USING(public.hub_dono('processos',processo_id));
CREATE POLICY vinculos_select ON processo_clientes FOR SELECT TO authenticated USING(public.hub_pode_processo(processo_id));
CREATE POLICY vinculos_insert ON processo_clientes FOR INSERT TO authenticated WITH CHECK(public.hub_dono('processos',processo_id) AND public.hub_dono('clientes',cliente_id));
CREATE POLICY vinculos_delete ON processo_clientes FOR DELETE TO authenticated USING(public.hub_dono('processos',processo_id));
CREATE POLICY historico_select ON processo_historico FOR SELECT TO authenticated USING(public.hub_pode_processo(processo_id));
CREATE POLICY historico_insert ON processo_historico FOR INSERT TO authenticated WITH CHECK(public.hub_dono('processos',processo_id) AND autor_id=auth.uid());
CREATE POLICY historico_delete ON processo_historico FOR DELETE TO authenticated USING(public.hub_dono('processos',processo_id));
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['prazos','compromissos'] LOOP
   EXECUTE format('CREATE POLICY individual_select ON %I FOR SELECT TO authenticated USING(public.is_active_member(auth.uid()) AND (proprietario_id=auth.uid() OR public.hub_pode_processo(processo_id)))',t);
   EXECUTE format('CREATE POLICY individual_insert ON %I FOR INSERT TO authenticated WITH CHECK(public.is_active_member(auth.uid()) AND proprietario_id=auth.uid() AND (processo_id IS NULL OR public.hub_dono(''processos'',processo_id)))',t);
   EXECUTE format('CREATE POLICY individual_update ON %I FOR UPDATE TO authenticated USING(public.hub_dono(%L,id)) WITH CHECK(proprietario_id=auth.uid() AND (processo_id IS NULL OR public.hub_dono(''processos'',processo_id)))',t,t);
 END LOOP;
END $$;
CREATE POLICY financeiro_select ON fin_lancamentos FOR SELECT TO authenticated USING(public.hub_pode_financeiro(id));
CREATE POLICY parcelas_select ON fin_parcelas FOR SELECT TO authenticated USING(public.hub_pode_financeiro(lancamento_id));
CREATE POLICY movimentos_select ON fin_movimentos FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM fin_parcelas p WHERE p.id=parcela_id AND public.hub_pode_financeiro(p.lancamento_id)));
CREATE POLICY edicoes_select ON fin_edicoes FOR SELECT TO authenticated USING(public.hub_pode_financeiro(lancamento_id));
CREATE POLICY google_vinculos_select ON agenda_google_vinculos FOR SELECT TO authenticated USING(public.hub_google_permitido());
CREATE POLICY google_obs_select ON google_evento_observacoes FOR SELECT TO authenticated USING(public.hub_google_permitido());
CREATE POLICY google_obs_insert ON google_evento_observacoes FOR INSERT TO authenticated WITH CHECK(public.hub_google_permitido());
CREATE POLICY google_obs_update ON google_evento_observacoes FOR UPDATE TO authenticated USING(public.hub_google_permitido()) WITH CHECK(public.hub_google_permitido());

-- Resumo de identificação do cliente compartilhado, sem CPF, contato, notas ou pasta geral.
CREATE OR REPLACE FUNCTION public.hub_clientes_compartilhados() RETURNS TABLE(id uuid,nome text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT DISTINCT c.id,c.nome FROM clientes c JOIN processo_clientes v ON v.cliente_id=c.id
 WHERE public.hub_pode_processo(v.processo_id) AND c.proprietario_id<>auth.uid();
$$;
-- Diretório mínimo para selecionar participantes, sem expor cadastro pessoal dos colegas.
CREATE OR REPLACE FUNCTION public.hub_equipe() RETURNS TABLE(id uuid,nome_completo text,ativo boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT p.id,p.nome_completo,p.ativo FROM profiles p WHERE public.is_active_member(auth.uid()) AND p.ativo ORDER BY p.nome_completo,p.id;
$$;
DROP POLICY IF EXISTS "Membros veem perfis" ON profiles;
DROP POLICY IF EXISTS "Admin edita perfis" ON profiles;
DROP POLICY IF EXISTS "Usuário edita o próprio perfil" ON profiles;
DROP POLICY IF EXISTS perfil_proprio_select ON profiles;
DROP POLICY IF EXISTS perfil_proprio_update ON profiles;
CREATE POLICY perfil_proprio_select ON profiles FOR SELECT TO authenticated USING(id=auth.uid() AND public.is_active_member(auth.uid()));
CREATE POLICY perfil_proprio_update ON profiles FOR UPDATE TO authenticated USING(id=auth.uid() AND public.is_active_member(auth.uid())) WITH CHECK(id=auth.uid());

-- Impede forjar/trocar propriedade ou ligar registros privados a processo/cliente de terceiros,
-- inclusive quando uma função SECURITY DEFINER grava em nome do usuário.
CREATE OR REPLACE FUNCTION public.hub_guard_proprietario() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE j jsonb:=to_jsonb(NEW); proc uuid:=nullif(j->>'processo_id','')::uuid; cli uuid:=nullif(j->>'cliente_id','')::uuid;
BEGIN
 IF NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Conta inativa' USING ERRCODE='42501'; END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.proprietario_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Proprietário inválido' USING ERRCODE='42501'; END IF;
 ELSE
   IF OLD.proprietario_id IS DISTINCT FROM auth.uid() OR NEW.proprietario_id IS DISTINCT FROM OLD.proprietario_id OR NEW.id IS DISTINCT FROM OLD.id THEN
     RAISE EXCEPTION 'Sem permissão para alterar este registro' USING ERRCODE='42501'; END IF;
 END IF;
 IF proc IS NOT NULL AND NOT public.hub_dono('processos',proc) THEN RAISE EXCEPTION 'Processo indisponível para edição' USING ERRCODE='42501'; END IF;
 IF cli IS NOT NULL AND NOT public.hub_dono('clientes',cli) THEN RAISE EXCEPTION 'Cliente indisponível para edição' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='compromissos' AND nullif(j->>'prazo_id','') IS NOT NULL AND NOT public.hub_dono('prazos',(j->>'prazo_id')::uuid) THEN RAISE EXCEPTION 'Prazo indisponível' USING ERRCODE='42501'; END IF;
 IF TG_TABLE_NAME='compromissos' AND TG_OP='UPDATE' AND NOT public.hub_google_permitido() AND EXISTS(SELECT 1 FROM agenda_google_vinculos v WHERE v.compromisso_id=OLD.id) THEN
   RAISE EXCEPTION 'Compromisso Google exige sincronização pela proprietária' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['clientes','processos','prazos','compromissos','fin_lancamentos'] LOOP
   EXECUTE format('DROP TRIGGER IF EXISTS aaa_hub_guard_proprietario ON %I',t);
   EXECUTE format('CREATE TRIGGER aaa_hub_guard_proprietario BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION hub_guard_proprietario()',t);
 END LOOP;
END $$;

-- Criação/edição e participantes numa única transação; o responsável não concede acesso.
CREATE OR REPLACE FUNCTION public.salvar_processo_compartilhado(p_id uuid,p_dados jsonb,p_clientes uuid[],p_participantes uuid[]) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE registro uuid; u uuid;
BEGIN
 IF p_id IS NOT NULL THEN PERFORM public.hub_exigir_dono('processos',p_id); END IF;
 IF coalesce(cardinality(p_participantes),0)>100 THEN RAISE EXCEPTION 'Participantes demais'; END IF;
 FOREACH u IN ARRAY coalesce(p_participantes,ARRAY[]::uuid[]) LOOP
 IF u IS NULL OR u=auth.uid() OR NOT public.is_active_member(u) THEN RAISE EXCEPTION 'Participante inválido' USING ERRCODE='22023'; END IF;
 END LOOP;
 registro:=public.salvar_processo_hub(p_id,p_dados,p_clientes);
 DELETE FROM processo_participantes WHERE processo_id=registro;
 INSERT INTO processo_participantes(processo_id,usuario_id) SELECT registro,v FROM (SELECT DISTINCT unnest(coalesce(p_participantes,ARRAY[]::uuid[])) v) q;
 RETURN registro;
END $$;

-- Armazenamento: manter buckets privados e substituir políticas antigas amplas.
UPDATE storage.buckets SET public=false WHERE id IN ('documentos','documentos-clientes','fotos-perfil');
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM pg_policies WHERE schemaname='storage' AND tablename='objects' LOOP
 IF r.policyname IN ('hub_storage_select','hub_storage_insert','hub_storage_delete','hub_foto_update') OR concat(r.qual,r.with_check) ~ '(documentos|fotos-perfil)' THEN
   EXECUTE format('DROP POLICY %I ON storage.objects',r.policyname);
 ELSE
   RAISE EXCEPTION 'Política de armazenamento ampla desconhecida: %. Revise antes de adicionar contas.',r.policyname;
 END IF;
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.hub_pode_arquivo(bucket text,caminho text,escrita boolean) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.is_active_member(auth.uid()) AND CASE
 WHEN bucket='fotos-perfil' THEN split_part(caminho,'/',1)=auth.uid()::text
 WHEN bucket='documentos-clientes' THEN EXISTS(SELECT 1 FROM clientes c WHERE c.id::text=split_part(caminho,'/',1) AND c.proprietario_id=auth.uid())
 WHEN bucket='documentos' THEN EXISTS(SELECT 1 FROM processos p WHERE p.id::text=split_part(caminho,'/',1)
   AND CASE WHEN escrita THEN p.proprietario_id=auth.uid() ELSE public.hub_pode_processo(p.id) END)
 ELSE false END;
$$;
CREATE POLICY hub_storage_select ON storage.objects FOR SELECT TO authenticated USING(public.hub_pode_arquivo(bucket_id,name,false));
CREATE POLICY hub_storage_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(public.hub_pode_arquivo(bucket_id,name,true) AND owner_id=auth.uid()::text);
CREATE POLICY hub_storage_delete ON storage.objects FOR DELETE TO authenticated USING(public.hub_pode_arquivo(bucket_id,name,true));
CREATE POLICY hub_foto_update ON storage.objects FOR UPDATE TO authenticated USING(bucket_id='fotos-perfil' AND public.hub_pode_arquivo(bucket_id,name,true)) WITH CHECK(bucket_id='fotos-perfil' AND public.hub_pode_arquivo(bucket_id,name,true));
CREATE POLICY processo_documentos_select ON processo_documentos FOR SELECT TO authenticated USING(public.hub_pode_processo(processo_id));
CREATE POLICY processo_documentos_insert ON processo_documentos FOR INSERT TO authenticated WITH CHECK(public.hub_dono('processos',processo_id) AND enviado_por=auth.uid() AND split_part(storage_path,'/',1)=processo_id::text AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='documentos' AND o.name=storage_path AND o.owner_id=auth.uid()::text));
CREATE POLICY processo_documentos_delete ON processo_documentos FOR DELETE TO authenticated USING(public.hub_dono('processos',processo_id) AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='documentos' AND o.name=storage_path));
CREATE POLICY cliente_documentos_select ON cliente_documentos FOR SELECT TO authenticated USING(public.hub_dono('clientes',cliente_id));
CREATE POLICY cliente_documentos_insert ON cliente_documentos FOR INSERT TO authenticated WITH CHECK(public.hub_dono('clientes',cliente_id) AND enviado_por=auth.uid() AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='documentos-clientes' AND o.name=storage_path AND o.owner_id=auth.uid()::text AND (o.metadata->>'size')::bigint=tamanho));
CREATE POLICY cliente_documentos_delete ON cliente_documentos FOR DELETE TO authenticated USING(public.hub_dono('clientes',cliente_id) AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='documentos-clientes' AND o.name=storage_path));

CREATE OR REPLACE FUNCTION public.fin_criar_lancamento(p_id uuid,p_dados jsonb,p_parcelas jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 existente jsonb; pedido jsonb; valor bigint; soma numeric; qtd integer; item jsonb; i integer := 0;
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
 VALUES(p_id,trim(p_dados->>'descricao'),p_dados->>'origem',p_dados->>'natureza',NULLIF(p_dados->>'tipo_honorario',''),NULLIF(p_dados->>'cliente_id','')::uuid,NULLIF(p_dados->>'processo_id','')::uuid,NULLIF(p_dados->>'responsavel_id','')::uuid,valor,(p_dados->>'data_lancamento')::date,NULLIF(trim(p_dados->>'observacoes'),''),qtd,pedido,auth.uid(),auth.uid());
 FOR item IN SELECT v FROM jsonb_array_elements(p_parcelas) AS x(v) LOOP
   i:=i+1;
   INSERT INTO public.fin_parcelas(lancamento_id,numero,valor_centavos,vencimento,updated_by)
   VALUES(p_id,i,(item->>'valor_centavos')::bigint,(item->>'vencimento')::date,auth.uid());
 END LOOP;
 RETURN p_id;
END; $$;

CREATE OR REPLACE FUNCTION public.fin_registrar_movimento(p_id uuid,p_parcela uuid,p_valor bigint,p_data date,p_observacoes text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parcela public.fin_parcelas%ROWTYPE; anterior public.fin_movimentos%ROWTYPE; recebido bigint;
BEGIN
 PERFORM public.hub_exigir_dono('fin_lancamentos',(SELECT lancamento_id FROM fin_parcelas WHERE id=p_parcela)); IF EXISTS(SELECT 1 FROM fin_movimentos WHERE id=p_id AND parcela_id<>p_parcela) THEN RAISE EXCEPTION 'Identificador indisponível' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,0));
 SELECT * INTO anterior FROM public.fin_movimentos WHERE id=p_id;
 IF FOUND THEN
   IF anterior.parcela_id=p_parcela AND anterior.valor_centavos=p_valor AND anterior.data_efetiva=p_data AND COALESCE(anterior.observacoes,'')=COALESCE(NULLIF(trim(p_observacoes),''),'') THEN RETURN p_id; END IF;
   RAISE EXCEPTION 'Identificador já utilizado por outro pagamento' USING ERRCODE='22023';
 END IF;
 SELECT * INTO parcela FROM public.fin_parcelas WHERE id=p_parcela FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Parcela indisponível' USING ERRCODE='P0002'; END IF;
 IF parcela.cancelado_em IS NOT NULL THEN RAISE EXCEPTION 'Parcela cancelada' USING ERRCODE='22023'; END IF;
 IF p_valor IS NULL OR p_valor<=0 OR p_data IS NULL OR p_data>(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
   RAISE EXCEPTION 'Informe valor positivo e uma data efetiva que não esteja no futuro' USING ERRCODE='22023';
 END IF;
 SELECT COALESCE(sum(valor_centavos),0) INTO recebido FROM public.fin_movimentos WHERE parcela_id=p_parcela AND estornado_em IS NULL;
 IF p_valor>parcela.valor_centavos-recebido THEN RAISE EXCEPTION 'Valor maior que o saldo da parcela; atualize os dados' USING ERRCODE='22003'; END IF;
 INSERT INTO public.fin_movimentos(id,parcela_id,valor_centavos,data_efetiva,observacoes,created_by)
 VALUES(p_id,p_parcela,p_valor,p_data,NULLIF(trim(p_observacoes),''),auth.uid());
 RETURN p_id;
END; $$;

CREATE OR REPLACE FUNCTION public.fin_estornar_movimento(p_id uuid,p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parcela_id uuid;
BEGIN
 PERFORM public.hub_exigir_dono('fin_lancamentos',(SELECT p.lancamento_id FROM fin_movimentos m JOIN fin_parcelas p ON p.id=m.parcela_id WHERE m.id=p_id));
 IF length(trim(COALESCE(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Justifique o estorno' USING ERRCODE='22023'; END IF;
 SELECT m.parcela_id INTO parcela_id FROM public.fin_movimentos m WHERE m.id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Movimento indisponível' USING ERRCODE='P0002'; END IF;
 PERFORM 1 FROM public.fin_parcelas WHERE id=parcela_id FOR UPDATE;
 UPDATE public.fin_movimentos SET estornado_em=now(),estornado_por=auth.uid(),motivo_estorno=trim(p_motivo)
 WHERE id=p_id AND estornado_em IS NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.fin_cancelar_saldo(p_id uuid,p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parcela public.fin_parcelas%ROWTYPE; recebido bigint;
BEGIN
 PERFORM public.hub_exigir_dono('fin_lancamentos',(SELECT lancamento_id FROM fin_parcelas WHERE id=p_id));
 IF length(trim(COALESCE(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Justifique o cancelamento' USING ERRCODE='22023'; END IF;
 SELECT * INTO parcela FROM public.fin_parcelas WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Parcela indisponível' USING ERRCODE='P0002'; END IF;
 IF parcela.cancelado_em IS NOT NULL THEN RETURN; END IF;
 SELECT COALESCE(sum(valor_centavos),0) INTO recebido FROM public.fin_movimentos WHERE parcela_id=p_id AND estornado_em IS NULL;
 IF recebido>=parcela.valor_centavos THEN RAISE EXCEPTION 'Parcela já quitada' USING ERRCODE='22023'; END IF;
 UPDATE public.fin_parcelas SET cancelado_em=now(),cancelado_por=auth.uid(),motivo_cancelamento=trim(p_motivo),updated_by=auth.uid(),updated_at=now() WHERE id=p_id;
END; $$;

CREATE OR REPLACE FUNCTION public.fin_alterar_vencimento(p_id uuid,p_data date) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 PERFORM public.hub_exigir_dono('fin_lancamentos',(SELECT lancamento_id FROM fin_parcelas WHERE id=p_id));
 IF p_data IS NULL THEN RAISE EXCEPTION 'Data obrigatória' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.fin_parcelas WHERE id=p_id AND cancelado_em IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Parcela indisponível ou cancelada' USING ERRCODE='P0002'; END IF;
 UPDATE public.fin_parcelas SET vencimento=p_data,updated_by=auth.uid(),updated_at=now() WHERE id=p_id;
END; $$;

CREATE OR REPLACE FUNCTION public.fin_editar_lancamento(p_id uuid,p_descricao text,p_observacoes text,p_responsavel uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 PERFORM public.hub_exigir_dono('fin_lancamentos',p_id);
 IF length(trim(COALESCE(p_descricao,''))) NOT BETWEEN 1 AND 250 THEN RAISE EXCEPTION 'Descrição obrigatória (até 250 caracteres)' USING ERRCODE='22023'; END IF;
 UPDATE public.fin_lancamentos SET descricao=trim(p_descricao),observacoes=NULLIF(trim(p_observacoes),''),responsavel_id=p_responsavel,updated_by=auth.uid(),updated_at=now() WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento indisponível' USING ERRCODE='P0002'; END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.fin_atualizar_lancamento(p_operacao uuid,p_id uuid,p_versao timestamptz,p_dados jsonb,p_parcelas jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
 l public.fin_lancamentos%ROWTYPE; p public.fin_parcelas%ROWTYPE;
 item jsonb; pedido jsonb; anterior jsonb; antes jsonb; depois jsonb;
 novo_valor bigint; nova_data date; recebido bigint; total numeric:=0; quantidade integer; original_parcelas jsonb;
BEGIN
 PERFORM public.hub_exigir_dono('fin_lancamentos',p_id);
 IF p_operacao IS NULL OR p_id IS NULL OR p_versao IS NULL THEN RAISE EXCEPTION 'Identificação e versão obrigatórias' USING ERRCODE='22023'; END IF;
 IF p_dados IS NULL OR jsonb_typeof(p_dados)<>'object' OR p_parcelas IS NULL OR jsonb_typeof(p_parcelas)<>'array' THEN RAISE EXCEPTION 'Dados inválidos' USING ERRCODE='22023'; END IF;
 pedido:=jsonb_build_object('id',p_id,'versao',p_versao,'dados',p_dados,'parcelas',p_parcelas);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_operacao::text,12));
 SELECT e.pedido INTO anterior FROM public.fin_edicoes e WHERE e.operacao_id=p_operacao;
 IF FOUND THEN
  IF anterior=pedido THEN RETURN; END IF;
  RAISE EXCEPTION 'Esta alteração já foi confirmada com outros dados. Feche e reabra o registro.' USING ERRCODE='40001';
 END IF;
 SELECT * INTO l FROM public.fin_lancamentos WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lançamento indisponível' USING ERRCODE='P0002'; END IF;
 IF l.updated_at IS DISTINCT FROM p_versao THEN RAISE EXCEPTION 'O lançamento mudou. Feche e reabra para editar a versão atual.' USING ERRCODE='40001'; END IF;
 IF length(trim(coalesce(p_dados->>'descricao',''))) NOT BETWEEN 1 AND 250 OR nullif(p_dados->>'data_lancamento','') IS NULL OR (p_dados->>'data_lancamento') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Descrição e data do lançamento obrigatórias' USING ERRCODE='22023'; END IF;
 IF length(coalesce(p_dados->>'observacoes',''))>10000 THEN RAISE EXCEPTION 'Observações muito longas' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.fin_parcelas WHERE lancamento_id=p_id ORDER BY id FOR UPDATE;
 SELECT count(*),jsonb_agg(to_jsonb(fp) ORDER BY numero) INTO quantidade,original_parcelas FROM public.fin_parcelas fp WHERE lancamento_id=p_id;
 IF quantidade<>jsonb_array_length(p_parcelas) OR quantidade NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Mantenha todas as parcelas deste lançamento' USING ERRCODE='22023'; END IF;
 IF (SELECT count(DISTINCT (x->>'id')::uuid) FROM jsonb_array_elements(p_parcelas) x)<>quantidade OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_parcelas) x WHERE NOT EXISTS(SELECT 1 FROM public.fin_parcelas fp WHERE fp.id=(x->>'id')::uuid AND fp.lancamento_id=p_id)) THEN RAISE EXCEPTION 'Parcelas incompatíveis com este lançamento' USING ERRCODE='22023'; END IF;
 antes:=jsonb_build_object('lancamento',to_jsonb(l),'parcelas',original_parcelas);
 FOR p IN SELECT * FROM public.fin_parcelas WHERE lancamento_id=p_id ORDER BY id LOOP
  SELECT x INTO item FROM jsonb_array_elements(p_parcelas) x WHERE (x->>'id')::uuid=p.id;
  IF (item->>'versao')::timestamptz IS DISTINCT FROM p.updated_at THEN RAISE EXCEPTION 'Uma parcela mudou. Feche e reabra o lançamento.' USING ERRCODE='40001'; END IF;
  IF coalesce(item->>'vencimento','') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Vencimento inválido' USING ERRCODE='22023'; END IF;
  novo_valor:=(item->>'valor_centavos')::bigint; nova_data:=(item->>'vencimento')::date;
  IF novo_valor IS NULL OR novo_valor NOT BETWEEN 1 AND 1000000000000 OR nova_data IS NULL THEN RAISE EXCEPTION 'Informe valor positivo e vencimento válido em cada parcela' USING ERRCODE='22023'; END IF;
  SELECT coalesce(sum(valor_centavos),0) INTO recebido FROM public.fin_movimentos WHERE parcela_id=p.id AND estornado_em IS NULL;
  IF (item->>'recebido_centavos')::bigint IS DISTINCT FROM recebido THEN RAISE EXCEPTION 'Os pagamentos desta parcela mudaram. Feche e reabra o lançamento.' USING ERRCODE='40001'; END IF;
  IF novo_valor<recebido THEN RAISE EXCEPTION 'O novo valor não pode ser menor que o valor já recebido ou pago' USING ERRCODE='22003'; END IF;
  IF p.cancelado_em IS NOT NULL AND (novo_valor<>p.valor_centavos OR nova_data<>p.vencimento) THEN RAISE EXCEPTION 'Parcelas canceladas ficam preservadas' USING ERRCODE='22023'; END IF;
  total:=total+novo_valor;
  IF novo_valor<>p.valor_centavos OR nova_data<>p.vencimento THEN UPDATE public.fin_parcelas SET valor_centavos=novo_valor,vencimento=nova_data,updated_by=auth.uid(),updated_at=now() WHERE id=p.id; END IF;
 END LOOP;
 IF total NOT BETWEEN 1 AND 1000000000000 THEN RAISE EXCEPTION 'Valor total fora do limite permitido' USING ERRCODE='22003'; END IF;
 UPDATE public.fin_lancamentos SET descricao=trim(p_dados->>'descricao'),observacoes=nullif(trim(p_dados->>'observacoes'),''),responsavel_id=nullif(p_dados->>'responsavel_id','')::uuid,data_lancamento=(p_dados->>'data_lancamento')::date,valor_centavos=total::bigint,updated_by=auth.uid(),updated_at=now() WHERE id=p_id;
 SELECT jsonb_build_object('lancamento',to_jsonb(fl),'parcelas',(SELECT jsonb_agg(to_jsonb(fp) ORDER BY numero) FROM public.fin_parcelas fp WHERE fp.lancamento_id=p_id)) INTO depois FROM public.fin_lancamentos fl WHERE fl.id=p_id;
 INSERT INTO public.fin_edicoes(operacao_id,lancamento_id,pedido,antes,depois,autor) VALUES(p_operacao,p_id,pedido,antes,depois,auth.uid());
END;$$;

CREATE OR REPLACE FUNCTION public.agenda_google_preparar(p_id uuid,p_dados jsonb,p_google_id text DEFAULT NULL,p_etag text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid:=p_id; v public.agenda_google_vinculos%ROWTYPE; c public.compromissos%ROWTYPE; op uuid:=gen_random_uuid();
BEGIN
 PERFORM public.hub_exigir_google();
 IF auth.uid() IS NULL OR NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';END IF;
 IF p_google_id IS NOT NULL THEN SELECT compromisso_id INTO v_id FROM public.agenda_google_vinculos WHERE evento_id=p_google_id;v_id:=coalesce(v_id,p_id);END IF;
 IF EXISTS(SELECT 1 FROM compromissos WHERE id=v_id) THEN PERFORM public.hub_exigir_dono('compromissos',v_id); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_id::text, 1));
 SELECT * INTO v FROM public.agenda_google_vinculos WHERE compromisso_id=v_id FOR UPDATE;
 IF v.reservado_ate>now() THEN RAISE EXCEPTION 'Outra gravação está em andamento. Aguarde e tente novamente.' USING ERRCODE='55P03';END IF;
 IF p_google_id IS NOT NULL AND v.evento_id IS NOT NULL AND v.evento_id<>p_google_id THEN RAISE EXCEPTION 'Vínculo incompatível' USING ERRCODE='22023';END IF;
 IF v.estado='cancelado' AND p_dados->>'status'<>'cancelado' THEN RAISE EXCEPTION 'Compromisso cancelado: crie um novo agendamento.' USING ERRCODE='22023';END IF;
 c:=jsonb_populate_record(NULL::public.compromissos,p_dados);
 INSERT INTO public.compromissos(id,titulo,tipo,descricao,inicio_data,inicio_hora,fim_data,fim_hora,dia_inteiro,local,link,processo_id,cliente_id,responsavel_id,status,lembrete_minutos)
 VALUES(v_id,c.titulo,c.tipo,c.descricao,c.inicio_data,c.inicio_hora,c.fim_data,c.fim_hora,c.dia_inteiro,c.local,c.link,c.processo_id,c.cliente_id,c.responsavel_id,c.status,c.lembrete_minutos)
 ON CONFLICT(id) DO UPDATE SET titulo=excluded.titulo,tipo=excluded.tipo,descricao=excluded.descricao,inicio_data=excluded.inicio_data,inicio_hora=excluded.inicio_hora,fim_data=excluded.fim_data,fim_hora=excluded.fim_hora,dia_inteiro=excluded.dia_inteiro,local=excluded.local,link=excluded.link,processo_id=excluded.processo_id,cliente_id=excluded.cliente_id,responsavel_id=excluded.responsavel_id,status=excluded.status,lembrete_minutos=excluded.lembrete_minutos
 RETURNING * INTO c;
 INSERT INTO public.agenda_google_vinculos(compromisso_id,evento_id,etag,estado,operacao_id,reservado_ate)
 VALUES(v_id,coalesce(p_google_id,'hub'||replace(v_id::text,'-','')),p_etag,'pendente',op,now()+interval '2 minutes')
 ON CONFLICT(compromisso_id) DO UPDATE SET estado='pendente',operacao_id=op,reservado_ate=now()+interval '2 minutes',updated_at=now()
 RETURNING * INTO v;
 RETURN jsonb_build_object('compromisso',to_jsonb(c),'vinculo',to_jsonb(v));
END;$$;

CREATE OR REPLACE FUNCTION public.agenda_google_finalizar(p_id uuid,p_operacao uuid,p_estado text,p_etag text DEFAULT NULL,p_evento jsonb DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v public.agenda_google_vinculos%ROWTYPE;
BEGIN
 PERFORM public.hub_exigir_google();
 IF auth.uid() IS NULL OR NOT public.is_active_member(auth.uid()) THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE='42501';END IF;
 IF p_estado NOT IN ('sincronizado','cancelado','erro') THEN RAISE EXCEPTION 'Estado inválido';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text, 1));
 SELECT * INTO v FROM public.agenda_google_vinculos WHERE compromisso_id=p_id FOR UPDATE;
 IF NOT FOUND OR v.operacao_id IS DISTINCT FROM p_operacao THEN RETURN false;END IF;
 UPDATE public.agenda_google_vinculos SET estado=p_estado,etag=coalesce(p_etag,etag),operacao_id=NULL,reservado_ate=NULL,updated_at=now() WHERE compromisso_id=p_id;
 IF p_estado='cancelado' THEN UPDATE public.compromissos SET status='cancelado' WHERE id=p_id;
 ELSIF p_estado='sincronizado' AND p_evento IS NOT NULL THEN
 UPDATE public.compromissos SET titulo=p_evento->>'titulo',inicio_data=(p_evento->>'inicio_data')::date,fim_data=(p_evento->>'fim_data')::date,inicio_hora=(p_evento->>'inicio_hora')::time,fim_hora=(p_evento->>'fim_hora')::time,dia_inteiro=(p_evento->>'dia_inteiro')::boolean,local=nullif(p_evento->>'local',''),descricao=nullif(p_evento->>'descricao',''),link=nullif(p_evento->>'reuniao','') WHERE id=p_id;
 END IF;
 RETURN true;
END;$$;

DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT p.oid::regprocedure AS assinatura,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND (p.proname LIKE 'hub_%' OR p.proname='salvar_processo_compartilhado') LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',r.assinatura);
 IF r.proname<>'hub_guard_proprietario' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',r.assinatura); END IF;
 END LOOP;
END $$;
COMMIT;
