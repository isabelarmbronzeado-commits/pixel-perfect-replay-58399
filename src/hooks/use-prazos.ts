import { completarIdentificacao } from "@/lib/acesso-privado";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { erroPrazos, relogioSP, type Prazo, type StatusPrazo } from "@/lib/prazos";

export function useRelogioSP() {
  const [agora, setAgora] = useState(relogioSP);
  useEffect(() => {
    const atualizar = () => setAgora(relogioSP());
    const timer = window.setInterval(atualizar, 15000);
    window.addEventListener("focus", atualizar);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", atualizar);
    };
  }, []);
  return agora;
}
export function usePrazos() {
  return useQuery({
    queryKey: ["prazos"],
    refetchInterval: 60000,
    queryFn: async () => {
      const registros: Prazo[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("prazos")
          .select(
            "*,processos!prazos_processo_id_fkey(id,titulo,numero,arquivado,status),profiles!prazos_responsavel_id_fkey(nome_completo,email)",
          )
          .order("data_vencimento")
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
export function useStatusPrazo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: StatusPrazo }) => {
      const { data, error } = await supabase
        .from("prazos")
        .update({ status })
        .eq("id", id)
        .select("id")
        .single();
      if (error || !data) throw error ?? new Error("Registro indisponível");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["prazos"] });
      toast.success("Status atualizado.");
    },
    onError: (e) => toast.error(erroPrazos(e)),
  });
}
