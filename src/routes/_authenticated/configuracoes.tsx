import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useProfile } from "@/hooks/use-profile";
import { useAcesso } from "@/hooks/use-acesso";
import { bancoPrivado } from "@/lib/acesso-privado";
import {
  cadastroPendente,
  validarCadastroMembro,
  type CadastroErros,
  type MembroCadastro,
} from "@/lib/membros";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Panel } from "@/components/hub/kit";
import { Button, Field, inputCls } from "@/components/hub/forms";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Usuários, permissões e integrações." },
      { property: "og:title", content: "Configurações · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Usuários, permissões e integrações." },
    ],
  }),
  component: Configuracoes,
});

function Configuracoes() {
  const perfil = useProfile();
  const acesso = useAcesso();
  const isAdmin = !!perfil.data?.isAdmin;
  const equipe = useQuery({
    queryKey: ["equipe"],
    queryFn: async () => {
      const { data, error } = await bancoPrivado(supabase).rpc("hub_equipe", {});
      if (error) throw error;
      return data;
    },
  });
  const membros = useQuery({
    queryKey: ["membros-cadastro"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("hub_admin_membros");
      if (error) throw error;
      return (data ?? []) as unknown as MembroCadastro[];
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Configurações" subtitle="Meu acesso, equipe do escritório e integrações" />
      <Panel title="Privacidade do meu acesso">
        <p className="text-sm">
          Você vê somente seus dados e os processos compartilhados com você, inclusive quando é
          Administradora. Ser responsável por um processo não concede acesso: o proprietário precisa
          selecionar seu perfil em Compartilhar com.
        </p>
        <p className="mt-3 text-sm">
          {acesso.isPending
            ? "Conferindo conexão…"
            : acesso.isError
              ? "Não foi possível conferir a conexão."
              : acesso.data?.google
                ? "Seu perfil usa a Agenda Jurídica do Google. Essa conexão é exclusiva do seu acesso."
                : "Sua agenda é cadastrada manualmente no hub, sem conexão Google."}
        </p>
      </Panel>

      {isAdmin && (
        <Panel title="Cadastro de membros">
          <p className="text-sm text-muted-foreground">
            A conta nasce no painel de usuários do backend. Aqui você completa a identificação de
            quem ainda não preencheu o próprio perfil. E-mail, papel e situação da conta não são
            alterados por esta tela.
          </p>
          {membros.isPending ? (
            <p className="mt-4 text-sm">Carregando…</p>
          ) : membros.isError ? (
            <p className="mt-4 text-sm" role="alert">
              Não foi possível carregar os membros.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {(membros.data ?? []).map((m) => (
                <MembroForm
                  key={m.id}
                  membro={m}
                  eoVoce={m.id === perfil.data?.profile?.id}
                />
              ))}
            </ul>
          )}
        </Panel>
      )}

      <Panel title="Perfis ativos do escritório">
        {equipe.isPending ? (
          <p>Carregando…</p>
        ) : equipe.isError ? (
          <p role="alert">Não foi possível carregar os perfis. Instale a atualização de permissões.</p>
        ) : (
          <ul className="divide-y divide-border">
            {equipe.data?.map((p) => (
              <li key={p.id} className="py-3 text-sm">
                {p.nome_completo || "Perfil sem nome"}
                {p.id === perfil.data?.profile?.id ? " · Você" : ""}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {isAdmin && (
        <Panel title="Adicionar novos acessos">
          <p className="text-sm">
            O cadastro público permanece desligado. Para incluir um advogado, crie a conta no painel
            de usuários/autenticação do projeto com o e-mail da pessoa; ela recebe o papel Advogado e
            começa sem clientes, processos ou conexão Google. Depois, complete a identificação dela
            no painel acima ou peça que ela preencha o próprio perfil na primeira entrada.
          </p>
          <p className="mt-3 text-sm">
            Depois, em Processos → Novo processo ou Editar → Compartilhar com, selecione os
            participantes. A criação de contas não é feita por esta tela.
          </p>
        </Panel>
      )}
    </div>
  );
}

function MembroForm({ membro, eoVoce }: { membro: MembroCadastro; eoVoce: boolean }) {
  const qc = useQueryClient();
  const [nome, setNome] = useState(membro.nome_completo);
  const [oabNumero, setOabNumero] = useState(membro.oab_numero ?? "");
  const [oabUf, setOabUf] = useState(membro.oab_uf ?? "");
  const [telefone, setTelefone] = useState(membro.telefone ?? "");
  const [erros, setErros] = useState<CadastroErros>({});

  const salvar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("hub_admin_completar_perfil", {
        p_usuario: membro.id,
        p_nome: nome.trim(),
        p_oab_numero: oabNumero.trim(),
        p_oab_uf: oabUf.trim().toUpperCase(),
        p_telefone: telefone.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`Cadastro de ${nome.trim() || membro.email} atualizado.`);
      qc.invalidateQueries({ queryKey: ["membros-cadastro"] });
      qc.invalidateQueries({ queryKey: ["equipe"] });
      qc.invalidateQueries({ queryKey: ["meu-perfil"] });
    },
    onError: (e) =>
      toast.error(`Não foi possível salvar. ${e instanceof Error ? e.message : ""}`.trim()),
  });

  const pendente = cadastroPendente(membro);
  const errosVisiveis = [erros.nome, erros.oabNumero, erros.oabUf].filter(Boolean);

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-medium text-foreground">
          {membro.email}
          {eoVoce ? " · Você" : ""}
          {membro.papel === "admin" ? " · Administradora" : " · Advogado"}
          {membro.ativo ? "" : " · conta inativa"}
        </p>
        {pendente && (
          <span className="rounded-full border border-copper/40 bg-copper/10 px-2 py-0.5 text-xs text-copper">
            Cadastro pendente
          </span>
        )}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Nome completo" className="sm:col-span-2">
          <input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} />
        </Field>
        <Field label="Nº OAB (opcional)">
          <input
            className={inputCls}
            value={oabNumero}
            onChange={(e) => setOabNumero(e.target.value)}
          />
        </Field>
        <Field label="UF (opcional)">
          <input
            className={inputCls}
            maxLength={2}
            value={oabUf}
            onChange={(e) => setOabUf(e.target.value)}
          />
        </Field>
        <Field label="Telefone (opcional)" className="sm:col-span-2">
          <input
            className={inputCls}
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
          />
        </Field>
      </div>

      {errosVisiveis.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-destructive" role="alert">
          {errosVisiveis.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}

      <div className="mt-3">
        <Button
          disabled={salvar.isPending}
          onClick={() => {
            const e = validarCadastroMembro({ nome, oabNumero, oabUf });
            setErros(e);
            if (Object.keys(e).length === 0) salvar.mutate();
          }}
        >
          {salvar.isPending ? "Salvando…" : "Salvar cadastro"}
        </Button>
      </div>
    </li>
  );
}
