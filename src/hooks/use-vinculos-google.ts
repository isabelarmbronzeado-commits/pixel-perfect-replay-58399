import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { ClienteAgenda, VinculoGoogle } from "@/lib/agenda-unificada";
export function useVinculosGoogle() {
  return useQuery({
    queryKey: ["agenda-vinculos"],
    queryFn: async () => {
      const banco = supabase as unknown as ClienteAgenda;
      const registros: VinculoGoogle[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await banco
          .from("agenda_google_vinculos")
          .select("*")
          .order("compromisso_id")
          .range(from, from + 499);
        if (error) throw error;
        registros.push(...data);
        if (data.length < 500) break;
      }
      return registros;
    },
  });
}
