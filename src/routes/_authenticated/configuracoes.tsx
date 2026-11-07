import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useProfile } from "@/hooks/use-profile";
import { useAcesso } from "@/hooks/use-acesso";
import { bancoPrivado } from "@/lib/acesso-privado";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Panel } from "@/components/hub/kit";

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
  const equipe = useQuery({
    queryKey: ["equipe"],
    queryFn: async () => {
      const { data, error } = await bancoPrivado(supabase).rpc("hub_equipe", {});
      if (error) throw error;
      return data;
    },
  });
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Configurações" subtitle="Meu acesso e perfis do escritório" />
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
      <Panel title="Perfis ativos do escritório">
        {equipe.isPending ? (
          <p>Carregando…</p>
        ) : equipe.isError ? (
          <p role="alert">
            Não foi possível carregar os perfis. Instale a atualização de permissões.
          </p>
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
      {perfil.data?.isAdmin && (
        <Panel title="Adicionar os dois acessos">
          <p className="text-sm">
            Após instalar e verificar as permissões, crie as duas contas pelo painel de
            usuários/autenticação do projeto. O cadastro público permanece desligado. Cada pessoa
            deve acessar com seu próprio e-mail e definir sua senha pelo fluxo de recuperação. Os
            novos perfis terão o papel Advogado e começarão sem clientes, processos ou conexão
            Google.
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
