import { bancoPrivado } from "@/lib/acesso-privado";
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
      const b = bancoPrivado(supabase);
      const participacoes: { processo_id: string; usuario_id: string }[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await b
          .from("processo_participantes")
          .select("processo_id,usuario_id")
          .order("processo_id")
          .order("usuario_id")
          .range(from, from + 499);
        if (error) throw error;
        participacoes.push(...data);
        if (data.length < 500) break;
      }
      const [{ data: nomes, error: en }, { data: equipe, error: ee }] = await Promise.all([
        b.rpc("hub_clientes_compartilhados", {}),
        b.rpc("hub_equipe", {}),
      ]);
      if (en || ee) throw en ?? ee;
      return registros.map((p) => ({
        ...p,
        participantes: (participacoes ?? [])
          .filter((v) => v.processo_id === p.id)
          .map((v) => v.usuario_id),
        profiles:
          p.profiles ??
          (equipe?.find((v) => v.id === p.responsavel_id)
            ? {
                nome_completo: equipe.find((v) => v.id === p.responsavel_id)!.nome_completo,
                email: "",
              }
            : null),
        processo_clientes: p.processo_clientes.map((v) => ({
          ...v,
          clientes:
            v.clientes ??
            (nomes?.find((n) => n.id === v.cliente_id)
              ? { nome: nomes.find((n) => n.id === v.cliente_id)!.nome }
              : null),
        })),
      }));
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
      const { data: pessoas, error } = await bancoPrivado(supabase).rpc("hub_equipe", {});
      if (error) throw error;
      return { clientes, pessoas: (pessoas ?? []).map((p) => ({ ...p, email: "" })) };
    },
  });
}
