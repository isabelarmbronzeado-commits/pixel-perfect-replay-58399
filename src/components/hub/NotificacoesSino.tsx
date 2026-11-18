import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { AlarmClock, Bell, BellRing, CalendarDays, Check, CheckCheck, Scale } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAlertasDispositivo } from "@/hooks/use-alertas-dispositivo";
import {
  contarNaoLidas,
  ehLembrete,
  notificacoesVisiveis,
  quandoNotificacao,
  SOME_APOS_LIDA_MS,
  textoNotificacao,
  type Notificacao,
} from "@/lib/notificacoes";

const CHAVE = ["notificacoes"] as const;

export function NotificacoesSino() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [lidasAgora, setLidasAgora] = useState<Record<string, number>>({});
  const [agora, setAgora] = useState(() => Date.now());

  const { data: lista = [], isError } = useQuery({
    queryKey: CHAVE,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("hub_listar_notificacoes");
      if (error) throw error;
      return (data ?? []) as Notificacao[];
    },
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  // Um alerta pop-up recebido atualiza o sininho na hora.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const aoReceber = (e: MessageEvent) => {
      if (e.data?.tipo === "hub-notificacao") void qc.invalidateQueries({ queryKey: CHAVE });
    };
    navigator.serviceWorker.addEventListener("message", aoReceber);
    return () => navigator.serviceWorker.removeEventListener("message", aoReceber);
  }, [qc]);

  const alertas = useAlertasDispositivo();

  // Atualiza o relógio para que as lidas sumam e os "há x min" se renovem.
  const temRecentes = Object.keys(lidasAgora).length > 0;
  useEffect(() => {
    if (!aberto && !temRecentes) return;
    const t = setInterval(() => setAgora(Date.now()), temRecentes ? 500 : 30_000);
    return () => clearInterval(t);
  }, [aberto, temRecentes]);
  useEffect(() => {
    if (!temRecentes) return;
    const limite = Date.now() - SOME_APOS_LIDA_MS;
    if (Object.values(lidasAgora).every((t) => t <= limite)) setLidasAgora({});
  }, [agora, lidasAgora, temRecentes]);

  const marcar = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from("hub_notificacoes")
        .update({ lida_em: new Date().toISOString() })
        .in("id", ids)
        .is("lida_em", null);
      if (error) throw error;
    },
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: CHAVE });
      const antes = qc.getQueryData<Notificacao[]>(CHAVE);
      const quando = new Date().toISOString();
      qc.setQueryData<Notificacao[]>(CHAVE, (l) =>
        (l ?? []).map((n) => (ids.includes(n.id) && !n.lida_em ? { ...n, lida_em: quando } : n)),
      );
      const t = Date.now();
      setAgora(t);
      setLidasAgora((m) => ({ ...m, ...Object.fromEntries(ids.map((id) => [id, t])) }));
      return { antes };
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.antes) qc.setQueryData(CHAVE, ctx.antes);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  });

  const visiveis = notificacoesVisiveis(lista, lidasAgora, agora);
  const naoLidas = contarNaoLidas(lista);

  function abrir(n: Notificacao) {
    if (!n.lida_em) marcar.mutate([n.id]);
    setAberto(false);
    if (n.processo_id) navigate({ to: "/processos", search: { processo: n.processo_id } });
    else if (n.compromisso_id) navigate({ to: "/agenda", search: { compromisso: n.compromisso_id } });
    else if (n.evento_google_id) navigate({ to: "/agenda", search: { evento: n.evento_google_id } });
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button
          aria-label={naoLidas ? `Notificações: ${naoLidas} não lidas` : "Notificações"}
          className="relative rounded-md p-2 text-muted-foreground hover:bg-muted"
        >
          <Bell className="h-5 w-5" />
          {naoLidas > 0 && (
            <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-accent-foreground">
              {naoLidas > 9 ? "9+" : naoLidas}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="font-display text-lg leading-none">Notificações</p>
          {naoLidas > 0 && (
            <button
              onClick={() => marcar.mutate(lista.filter((n) => !n.lida_em).map((n) => n.id))}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-primary hover:bg-muted"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Marcar todas como lidas
            </button>
          )}
        </div>
        {isError ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            Não foi possível carregar as notificações.
          </p>
        ) : visiveis.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma notificação</p>
        ) : (
          <ul className="max-h-96 divide-y divide-border overflow-y-auto">
            {visiveis.map((n) => {
              const lida = !!n.lida_em;
              const Icone = ehLembrete(n) ? AlarmClock : n.processo_id ? Scale : CalendarDays;
              return (
                <li
                  key={n.id}
                  className={`flex items-start gap-3 px-4 py-3 transition-opacity duration-500 ${lida ? "opacity-50" : ""}`}
                >
                  <Icone className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <button onClick={() => abrir(n)} className="min-w-0 flex-1 text-left">
                    <span className="block text-sm leading-snug">{textoNotificacao(n)}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {lida ? "Lida" : quandoNotificacao(n.criada_em, agora)}
                    </span>
                  </button>
                  {!lida && (
                    <button
                      onClick={() => marcar.mutate([n.id])}
                      aria-label="Marcar como lida"
                      title="Marcar como lida"
                      className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {alertas.suporta !== undefined && alertas.config?.chave !== null && (
          <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
            {!alertas.suporta ? (
              <p>
                Para receber alertas no iPhone, adicione o Hub à Tela de Início pelo Safari e abra
                pelo ícone.
              </p>
            ) : alertas.config?.ativo ? (
              <p className="flex items-center gap-1.5">
                <BellRing className="h-3.5 w-3.5 text-accent" />
                Alertas pop-up ativos neste dispositivo.
              </p>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <p>Receba alertas pop-up neste dispositivo.</p>
                <button
                  onClick={() => void alertas.alternar()}
                  disabled={!alertas.registro || alertas.ocupado}
                  className="shrink-0 rounded-md border border-border px-2 py-1 text-xs font-medium text-primary hover:bg-muted disabled:opacity-50"
                >
                  {alertas.ocupado ? "Aguarde…" : "Ativar"}
                </button>
              </div>
            )}
            {alertas.mensagem && (
              <p role="status" className="mt-1.5 text-foreground">
                {alertas.mensagem}
              </p>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
