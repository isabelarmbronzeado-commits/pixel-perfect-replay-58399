// Alertas pop-up do Bronzeado Advocacia | Hub (somente notificações; não guarda páginas em cache).
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const UUID = /^[0-9a-f-]{36}$/;
const EVENTO_GOOGLE = /^[A-Za-z0-9_-]{1,1024}$/;
// Aviso genérico quando o conteúdo não puder ser lido: o iPhone desativa os
// alertas de sites que recebem avisos sem mostrar nada na tela.
const GENERICO = { titulo: "Bronzeado Hub", corpo: "Você tem um novo aviso no Hub.", url: "/" };

function montar(data) {
  if (!data || !UUID.test(data.tag)) return null;
  const google = data.assunto === "google";
  if (google ? !EVENTO_GOOGLE.test(data.alvo) : !UUID.test(data.alvo)) return null;
  if (!google && data.assunto !== "processo" && data.assunto !== "compromisso") return null;
  const url =
    data.assunto === "processo"
      ? `/processos?processo=${data.alvo}`
      : google
        ? `/agenda?evento=${data.alvo}`
        : `/agenda?compromisso=${data.alvo}`;
  if (data.tipo === "adicao") {
    return {
      titulo:
        data.assunto === "processo"
          ? "Novo processo compartilhado"
          : "Novo compromisso compartilhado",
      corpo: `Um colega incluiu você em um ${data.assunto}. Toque para abrir no Hub.`,
      url,
    };
  }
  if (
    data.tipo !== "lembrete" ||
    typeof data.audiencia !== "boolean" ||
    typeof data.diaInteiro !== "boolean" ||
    !Number.isInteger(data.minutos) ||
    data.minutos < 0 ||
    data.minutos > 1440
  )
    return null;
  const assunto = data.audiencia ? "Audiência" : "Compromisso";
  const quando = data.diaInteiro
    ? "hoje"
    : data.minutos === 0
      ? "agora"
      : `em ${data.minutos} ${data.minutos === 1 ? "minuto" : "minutos"}`;
  return { titulo: `${assunto} ${quando}`, corpo: "Toque para ver os detalhes na agenda do Hub.", url };
}

self.addEventListener("push", (event) => {
  let data;
  try {
    data = event.data?.json();
  } catch {
    data = null;
  }
  const aviso = montar(data) ?? GENERICO;
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(aviso.titulo, {
        body: aviso.corpo,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: data && UUID.test(data.tag) ? data.tag : "hub-aviso",
        data: { url: aviso.url },
      });
      // Atualiza o sininho nas abas abertas do Hub.
      const abas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const aba of abas) aba.postMessage({ tipo: "hub-notificacao" });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const destino = event.notification.data?.url;
  const url = typeof destino === "string" && destino.startsWith("/") ? destino : "/";
  event.waitUntil(
    (async () => {
      const abas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const aba of abas) {
        if (new URL(aba.url).origin === self.location.origin && "focus" in aba) {
          await aba.focus();
          if ("navigate" in aba) await aba.navigate(url).catch(() => {});
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
