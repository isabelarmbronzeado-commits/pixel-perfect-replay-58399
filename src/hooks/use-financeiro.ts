import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";
import type { Lancamento, Parcela, Movimento } from "@/lib/financeiro";
// Paginação independente evita truncar parcelas/movimentos por limite de relações aninhadas.
export function useFinanceiro() {
  const perfil = useProfile();
  return useQuery({
    queryKey: ["financeiro"],
    enabled: !!perfil.data?.isAdmin,
    staleTime: 30000,
    queryFn: async () => {
      const id = perfil.data?.profile?.id;
      if (!id) throw { code: "42501" };
      const [ativo, admin] = await Promise.all([
        supabase.rpc("is_active_member", { _user_id: id }),
        supabase.rpc("has_role", { _user_id: id, _role: "admin" }),
      ]);
      if (ativo.error || admin.error) throw ativo.error ?? admin.error;
      if (!ativo.data || !admin.data) throw { code: "42501" };
      const lancamentos: Omit<Lancamento, "fin_parcelas">[] = [];
      const parcelas: Omit<Parcela, "fin_movimentos">[] = [];
      const movimentos: Movimento[] = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("fin_lancamentos")
          .select(
            "*,clientes!fin_lancamentos_cliente_id_fkey(nome),processos!fin_lancamentos_processo_id_fkey(id,titulo,numero,area,arquivado,status),profiles!fin_lancamentos_responsavel_id_fkey(nome_completo,email)",
          )
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, from + 499);
        if (error) throw error;
        lancamentos.push(...data);
        if (data.length < 500) break;
      }
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("fin_parcelas")
          .select("*")
          .order("id")
          .range(from, from + 499);
        if (error) throw error;
        parcelas.push(...data);
        if (data.length < 500) break;
      }
      for (let from = 0; ; from += 500) {
        const { data, error } = await supabase
          .from("fin_movimentos")
          .select("*")
          .order("id")
          .range(from, from + 499);
        if (error) throw error;
        movimentos.push(...data);
        if (data.length < 500) break;
      }
      const porParcela = new Map<string, Movimento[]>();
      for (const m of movimentos) {
        const lista = porParcela.get(m.parcela_id) ?? [];
        lista.push(m);
        porParcela.set(m.parcela_id, lista);
      }
      const porLancamento = new Map<string, Parcela[]>();
      for (const p of parcelas) {
        const lista = porLancamento.get(p.lancamento_id) ?? [];
        lista.push({ ...p, fin_movimentos: porParcela.get(p.id) ?? [] });
        porLancamento.set(p.lancamento_id, lista);
      }
      return lancamentos.map((l) => ({
        ...l,
        fin_parcelas: (porLancamento.get(l.id) ?? []).sort((a, b) => a.numero - b.numero),
      }));
    },
  });
}
