import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { bancoPrivado } from "@/lib/acesso-privado";
export function useAcesso() {
  return useQuery({
    queryKey: ["acesso-privado"],
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) throw new Error("Entre novamente no sistema.");
      const b = bancoPrivado(supabase);
      const { data: google, error: eg } = await b.rpc("hub_google_permitido", {});
      if (eg)
        throw new Error(
          "Instale 0014_perfis_privados_compartilhamento.sql para configurar os acessos.",
        );
      return { id: data.user.id, google: google === true };
    },
  });
}
