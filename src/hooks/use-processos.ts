import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Processo } from "@/lib/processos";

// Paginação para não limitar silenciosamente o painel ao limite padrão de 1.000 registros.
export function useProcessos() {
  return useQuery({
    queryKey: ["processos"],
    queryFn: async () => {
      const registros: Processo[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("processos")
          .select(
            "*,profiles!processos_responsavel_id_fkey(nome_completo,email),processo_clientes(cliente_id,clientes(nome))",
          )
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, from + 499);
        if (error) throw error;
        registros.push(...data);
        if (data.length < 500) break;
      }
      return registros;
    },
  });
}
export function useOpcoesProcesso() {
  return useQuery({
    queryKey: ["opcoes-processo"],
    queryFn: async () => {
      const clientes: { id: string; nome: string }[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("clientes")
          .select("id,nome")
          .order("nome")
          .order("id")
          .range(from, from + 499);
        if (error) throw error;
        clientes.push(...data);
        if (data.length < 500) break;
      }
      const { data: pessoas, error } = await supabase
        .from("profiles")
        .select("id,nome_completo,email,ativo")
        .order("nome_completo");
      if (error) throw error;
      return { clientes, pessoas };
    },
  });
}
