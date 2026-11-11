import { desativarAgendaPush } from "./agenda-push.functions";

export function suportaAgendaPush() {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function cancelarAgendaPushNesteDispositivo() {
  if (!suportaAgendaPush()) return;
  const registro = await navigator.serviceWorker.getRegistration("/agenda");
  if (
    new URL(registro?.active?.scriptURL ?? "/sem-worker", location.origin).pathname !==
    "/agenda-push.js"
  )
    return;
  const inscricao = await registro?.pushManager.getSubscription();
  if (!inscricao) return;
  await inscricao.unsubscribe();
  await desativarAgendaPush({
    data: { endpoint: inscricao.endpoint },
    signal: AbortSignal.timeout(4000),
  });
}
