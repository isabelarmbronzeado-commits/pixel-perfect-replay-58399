self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data;
  try {
    data = event.data?.json();
  } catch {
    return;
  }
  if (
    !data ||
    typeof data.audiencia !== "boolean" ||
    typeof data.diaInteiro !== "boolean" ||
    !Number.isInteger(data.minutos) ||
    data.minutos < 0 ||
    data.minutos > 1440 ||
    !/^[0-9a-f-]{36}$/.test(data.tag)
  )
    return;
  const assunto = data.audiencia ? "Audiência" : "Compromisso";
  const quando = data.diaInteiro
    ? data.minutos > 720
      ? "amanhã"
      : "hoje"
    : data.minutos === 0
      ? "agora"
      : `em ${data.minutos} ${data.minutos === 1 ? "minuto" : "minutos"}`;
  event.waitUntil(
    self.registration.showNotification(`${assunto} ${quando}`, {
      body: "Abra a agenda do Hub para ver os detalhes.",
      icon: "/hub-notificacao-192.png",
      tag: data.tag,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/agenda"));
});
