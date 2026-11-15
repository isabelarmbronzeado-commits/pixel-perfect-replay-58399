import { useCallback, useEffect, useState } from "react";
import { ativarAgendaPush, consultarAgendaPush } from "@/lib/agenda-push.functions";
import { cancelarAgendaPushNesteDispositivo, suportaAgendaPush } from "@/lib/agenda-push.browser";

type Config = Awaited<ReturnType<typeof consultarAgendaPush>>;
const EVENTO = "hub-alertas-alterados";

/**
 * Estado dos alertas pop-up (notificações do sistema) neste aparelho.
 * Usado no sininho e na Agenda; as duas telas se mantêm em sincronia.
 */
export function useAlertasDispositivo() {
  const [suporta, setSuporta] = useState<boolean>();
  const [registro, setRegistro] = useState<ServiceWorkerRegistration>();
  const [config, setConfig] = useState<Config>();
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    const recarregar = () => setVersao((v) => v + 1);
    window.addEventListener(EVENTO, recarregar);
    return () => window.removeEventListener(EVENTO, recarregar);
  }, []);

  useEffect(() => {
    let atual = true;
    const possivel = suportaAgendaPush();
    setSuporta(possivel);
    if (!possivel) return;
    async function carregar() {
      const existente = await navigator.serviceWorker.getRegistration("/");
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
      if (atual) setMensagem("Não foi possível carregar os alertas. Recarregue a página.");
    });
    return () => {
      atual = false;
    };
  }, [versao]);

  const alternar = useCallback(async () => {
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
        "Não foi possível atualizar os alertas. Confira a permissão do dispositivo e tente novamente.",
      );
    } finally {
      setOcupado(false);
      window.dispatchEvent(new Event(EVENTO));
    }
  }, [registro, config, ocupado]);

  return { suporta, registro, config, ocupado, mensagem, alternar };
}
