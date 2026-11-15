import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { bancoPrivado, type NotificacaoHub } from "@/lib/acesso-privado";

const banco = () => bancoPrivado(supabase);
const dataAviso = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function NotificacoesHub({ usuarioId }: { usuarioId: string }) {
  const [aberto, setAberto] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const chave = ["notificacoes-hub", usuarioId] as const;
  const avisos = useQuery({
    queryKey: chave,
    refetchInterval: 20000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await banco().rpc("hub_listar_notificacoes", {});
      if (error) throw error;
      return data ?? [];
    },
  });
  const marcar = useMutation({
    mutationFn: async (id: string | null) => {
      const consulta = banco()
        .from("hub_notificacoes")
        .update({ lida_em: new Date().toISOString() })
        .eq("destinatario_id", usuarioId)
        .is("lida_em", null);
      const { error } = await (id ? consulta.eq("id", id) : consulta);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chave }),
  });
  const total = avisos.data?.[0]?.nao_lidas ?? 0;

  async function abrirAviso(aviso: NotificacaoHub) {
    if (!aviso.lida_em) {
      try {
        await marcar.mutateAsync(aviso.id);
      } catch {
        return;
      }
    }
    setAberto(false);
    if (aviso.processo_id) {
      void qc.invalidateQueries({ queryKey: ["processos"] });
      await navigate({ to: "/processos", search: { processo: aviso.processo_id } });
    } else if (aviso.compromisso_id) {
      void qc.invalidateQueries({ queryKey: ["agenda"] });
      await navigate({ to: "/agenda", search: { compromisso: aviso.compromisso_id } });
    }
  }

  return (
    <Popover
      open={aberto}
      onOpenChange={(proximo) => {
        setAberto(proximo);
        if (proximo) {
          marcar.reset();
          void avisos.refetch();
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={
            total
              ? `Notificações (${total} ${total === 1 ? "não lida" : "não lidas"})`
              : "Notificações"
          }
          className="relative rounded-md p-2 text-muted-foreground hover:bg-muted"
        >
          <Bell className="size-5" aria-hidden="true" />
          {total > 0 && (
            <span
              aria-hidden="true"
              className="absolute right-0 top-0 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-4 text-primary-foreground"
            >
              {total > 99 ? "99+" : total}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Notificações do Hub"
        className="w-[min(22rem,calc(100vw-1.5rem))] p-0"
      >
        <div className="flex items-center justify-between gap-2 border-b p-3">
          <h2 className="text-sm font-semibold">Notificações</h2>
          {total > 0 && (
            <button
              type="button"
              className="text-xs text-primary hover:underline disabled:opacity-50"
              disabled={marcar.isPending || avisos.isError}
              onClick={() => marcar.mutate(null)}
            >
              Marcar todas como lidas
            </button>
          )}
        </div>
        {avisos.isError ? (
          <p role="status" className="p-3 text-sm text-muted-foreground">
            Não foi possível carregar as notificações.
          </p>
        ) : avisos.isPending ? (
          <p role="status" className="p-3 text-sm text-muted-foreground">
            Carregando…
          </p>
        ) : !avisos.data?.length ? (
          <p className="p-3 text-sm text-muted-foreground">Você ainda não tem notificações.</p>
        ) : (
          <ul className="max-h-[min(24rem,65vh)] divide-y overflow-auto">
            {avisos.data.map((aviso) => (
              <li key={aviso.id}>
                <button
                  type="button"
                  disabled={marcar.isPending}
                  onClick={() => void abrirAviso(aviso)}
                  className="block w-full space-y-0.5 px-3 py-2.5 text-left text-sm hover:bg-muted focus-visible:bg-muted"
                >
                  <span className="block text-xs text-muted-foreground">
                    {aviso.autor_nome.trim() || "Um colega"}{" "}
                    {aviso.processo_id
                      ? "adicionou você a um processo"
                      : "compartilhou um evento com você"}
                  </span>
                  <span className={`block break-words ${aviso.lida_em ? "" : "font-semibold"}`}>
                    {aviso.titulo}
                    {!aviso.lida_em && <span className="sr-only"> (não lida)</span>}
                  </span>
                  <time dateTime={aviso.criada_em} className="block text-xs text-muted-foreground">
                    {dataAviso.format(new Date(aviso.criada_em))}
                  </time>
                </button>
              </li>
            ))}
          </ul>
        )}
        {marcar.isError && (
          <p role="alert" className="border-t p-3 text-xs text-destructive">
            Não foi possível marcar a notificação como lida. Tente novamente.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
