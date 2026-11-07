import { useProfile } from "@/hooks/use-profile";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/hub/AppShell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const perfil = useProfile();
  if (perfil.isPending)
    return (
      <p className="p-6" role="status">
        Carregando seu acesso…
      </p>
    );
  if (perfil.isError || !perfil.data?.profile)
    return (
      <div className="space-y-3 p-6">
        <p role="alert">Seu perfil não está disponível ou está inativo.</p>
        <button
          className="underline"
          onClick={async () => {
            await supabase.auth.signOut();
            window.location.assign("/auth");
          }}
        >
          Voltar ao login
        </button>
      </div>
    );
  return (
    <AppShell key={perfil.data.profile.id}>
      <Outlet />
    </AppShell>
  );
}
