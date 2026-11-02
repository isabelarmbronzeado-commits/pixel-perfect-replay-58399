import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Profile = {
  id: string; nome_completo: string; email: string; oab_numero: string | null;
  oab_uf: string | null; telefone: string | null; foto_path: string | null;
};

export function useProfile() {
  return useQuery({
    queryKey: ["meu-perfil"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [{ data: profile, error }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("id,nome_completo,email,oab_numero,oab_uf,telefone,foto_path").eq("id", u.user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", u.user.id),
      ]);
      if (error) throw error;
      let fotoUrl: string | null = null;
      if (profile?.foto_path) {
        const { data } = await supabase.storage.from("fotos-perfil").createSignedUrl(profile.foto_path, 3600);
        fotoUrl = data?.signedUrl ?? null;
      }
      const isAdmin = (roles ?? []).some((r) => r.role === "admin");
      return { profile: profile as Profile | null, isAdmin, fotoUrl };
    },
  });
}

export const initials = (name: string, email = "") =>
  (name.trim() || email).split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "—";
