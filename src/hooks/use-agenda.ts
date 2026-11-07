import { completarIdentificacao } from "@/lib/acesso-privado";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Compromisso } from "@/lib/agenda";
export function useAgenda() {
  return useQuery({
    queryKey: ["agenda"],
    staleTime: 30000,
    refetchInterval: 60000,
    queryFn: async () => {
      const registros: Compromisso[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("compromissos")
          .select(
            "*,clientes!compromissos_cliente_id_fkey(nome),processos!compromissos_processo_id_fkey(id,titulo,numero,arquivado,status),profiles!compromissos_responsavel_id_fkey(nome_completo,email)",
          )
          .order("inicio_data")
          .order("id")
          .range(from, from + 499);
        if (error) throw error;
        registros.push(...data);
        if (data.length < 500) break;
      }
      return completarIdentificacao(supabase, registros);
    },
  });
}
