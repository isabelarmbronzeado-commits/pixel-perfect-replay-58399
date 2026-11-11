import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/hub/forms";
import { ativarAgendaPush, consultarAgendaPush } from "@/lib/agenda-push.functions";
import { cancelarAgendaPushNesteDispositivo, suportaAgendaPush } from "@/lib/agenda-push.browser";

type Config = Awaited<ReturnType<typeof consultarAgendaPush>>;

export function NotificacoesAgenda() {
  const [suporta, setSuporta] = useState<boolean>();
  const [registro, setRegistro] = useState<ServiceWorkerRegistration>();
  const [config, setConfig] = useState<Config>();
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState("");
  useEffect(() => {
    let atual = true;
    const possivel = suportaAgendaPush();
    setSuporta(possivel);
    if (!possivel) return;
    async function carregar() {
      const existente = await navigator.serviceWorker.getRegistration("/agenda");
      const worker = existente?.active ?? existente?.waiting ?? existente?.installing;
      if (worker && new URL(worker.scriptURL).pathname !== "/agenda-push.js") {
        throw new Error("Outro serviço já controla a página.");
      }
      const assinatura = await existente?.pushManager.getSubscription();
      const c = await consultarAgendaPush({ data: { endpoint: assinatura?.endpoint } });
      if (!atual) return;
      setConfig(c);
      if (!c.chave) return;
      await navigator.serviceWorker.register("/agenda-push.js", { scope: "/" });
      const pronto = await navigator.serviceWorker.ready;
      if (atual) setRegistro(pronto);
    }
    void carregar().catch(() => {
      if (atual) setMensagem("Não foi possível carregar as notificações. Recarregue a página.");
    });
    return () => {
      atual = false;
    };
  }, []);

  async function alternar() {
    if (!registro || !config?.chave || ocupado) return;
    setOcupado(true);
    setMensagem("");
    try {
      if (config.ativo) {
        await cancelarAgendaPushNesteDispositivo();
        setConfig({ ...config, ativo: false });
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") {
        setMensagem("Permita notificações nas configurações do navegador ou do celular.");
        return;
      }
      const existente = await registro.pushManager.getSubscription();
      const chave = Uint8Array.from(atob(config.chave.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
        c.charCodeAt(0),
      );
      const assinatura =
        existente ??
        (await registro.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: chave,
        }));
      const { keys } = assinatura.toJSON();
      const p256dh = keys?.["p256dh"];
      const segredo = keys?.["auth"];
      if (!p256dh || !segredo) throw new Error("Inscrição incompleta");
      await ativarAgendaPush({ data: { endpoint: assinatura.endpoint, p256dh, segredo } });
      setConfig({ ...config, ativo: true });
    } catch {
      setMensagem(
        "Não foi possível atualizar as notificações. Confira a permissão do dispositivo e tente novamente.",
      );
    } finally {
      setOcupado(false);
    }
  }

  if (suporta === undefined) return null;
  return (
    <section
      aria-label="Notificações da agenda"
      className="mb-4 rounded-lg border border-border p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Notificações neste dispositivo</p>
          <p className="text-xs text-muted-foreground">
            {!suporta
              ? "No iPhone, adicione o Hub à Tela de Início pelo Safari e abra pelo ícone. Em outros aparelhos, use um navegador compatível."
              : !config
                ? "Consultando a configuração…"
                : !config.chave
                  ? "O envio de notificações ainda precisa ser configurado pelo escritório."
                  : config.ativo
                    ? "Ativadas neste dispositivo."
                    : "Ative para receber lembretes de compromissos do Hub."}
          </p>
          {config?.chave && !config.operacional && (
            <p className="text-xs text-muted-foreground">
              O serviço de envio ainda não confirmou o agendamento.
            </p>
          )}
        </div>
        {config?.chave && (
          <Button
            type="button"
            variant="outline"
            disabled={!registro || ocupado}
            onClick={alternar}
          >
            {config.ativo ? <BellOff className="size-4" /> : <Bell className="size-4" />}
            {ocupado ? "Aguarde…" : config.ativo ? "Desativar notificações" : "Ativar notificações"}
          </Button>
        )}
      </div>
      {mensagem && (
        <p role="status" className="mt-2 text-sm">
          {mensagem}
        </p>
      )}
    </section>
  );
}
