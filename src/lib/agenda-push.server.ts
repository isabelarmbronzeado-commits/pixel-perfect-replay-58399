import {
  bancoAgendaPush,
  conteudoPush,
  eventosParaLembrete,
  urlPush,
  validadePush,
  type EnvioAgendaPush,
} from "./agenda-push";

const utf8 = new TextEncoder();
const b64 = (v: Uint8Array) => Buffer.from(v).toString("base64url");
const bytes = (v: string) => new Uint8Array(Buffer.from(v, "base64url"));
function juntar(...partes: Uint8Array[]) {
  const saida = new Uint8Array(partes.reduce((n, parte) => n + parte.length, 0));
  let i = 0;
  for (const parte of partes) {
    saida.set(parte, i);
    i += parte.length;
  }
  return saida;
}

export function configuracaoPush(env = process.env) {
  const publica = env["AGENDA_PUSH_PUBLIC_KEY"];
  const privada = env["AGENDA_PUSH_PRIVATE_KEY"];
  const contato = env["AGENDA_PUSH_CONTACT"];
  if (
    !publica ||
    !/^[\w-]{87}$/.test(publica) ||
    bytes(publica)[0] !== 4 ||
    !privada ||
    !/^[\w-]{43}$/.test(privada) ||
    !contato ||
    !/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contato)
  )
    return null;
  return { publica, privada, contato };
}
type ConfigPush = NonNullable<ReturnType<typeof configuracaoPush>>;

export async function validarChaveDispositivo(chave: string) {
  try {
    await crypto.subtle.importKey(
      "raw",
      bytes(chave),
      { name: "ECDH", namedCurve: "P-256" },
      false,
      [],
    );
    return true;
  } catch {
    return false;
  }
}

async function derivar(
  material: Uint8Array<ArrayBuffer>,
  sal: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  bits: number,
) {
  const chave = await crypto.subtle.importKey("raw", material, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, chave, bits),
  );
}

export async function requisicaoPush(envio: EnvioAgendaPush, conf: ConfigPush) {
  const url = urlPush(envio.endpoint);
  if (!url) return null;
  const publica = bytes(conf.publica);
  const vapid = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: b64(publica.slice(1, 33)),
      y: b64(publica.slice(33)),
      d: conf.privada,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const jwt =
    b64(utf8.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))) +
    "." +
    b64(
      utf8.encode(
        JSON.stringify({
          aud: url.origin,
          exp: Math.floor(Date.now() / 1000) + 3600,
          sub: conf.contato,
        }),
      ),
    );
  const assinatura = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    vapid,
    utf8.encode(jwt),
  );

  // RFC 8291: chave efêmera por mensagem e conteúdo criptografado para o dispositivo.
  const dispositivo = bytes(envio.p256dh);
  const remoto = await crypto.subtle.importKey(
    "raw",
    dispositivo,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ]);
  const localPublica = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const compartilhada = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: remoto }, local.privateKey, 256),
  );
  const ikm = await derivar(
    compartilhada,
    bytes(envio.segredo),
    juntar(utf8.encode("WebPush: info\0"), dispositivo, localPublica),
    256,
  );
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const material = await derivar(ikm, sal, utf8.encode("Content-Encoding: aes128gcm\0"), 128);
  const nonce = await derivar(ikm, sal, utf8.encode("Content-Encoding: nonce\0"), 96);
  const chave = await crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt"]);
  const payload = utf8.encode(JSON.stringify(conteudoPush(envio)));
  const cifrado = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    chave,
    juntar(payload, Uint8Array.of(2)),
  );
  const tamanho = new Uint8Array(4);
  new DataView(tamanho.buffer).setUint32(0, 4096);
  return {
    url,
    init: {
      method: "POST",
      // O runtime do servidor rejeita redirect:"error"; um redirecionamento vira falha (não ok).
      redirect: "manual",
      headers: {
        Authorization: `vapid t=${jwt}.${b64(new Uint8Array(assinatura))}, k=${conf.publica}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(validadePush(envio)),
        Urgency: "high",
      },
      body: juntar(
        sal,
        tamanho,
        Uint8Array.of(localPublica.length),
        localPublica,
        new Uint8Array(cifrado),
      ),
    } satisfies RequestInit,
  };
}

/**
 * Eventos criados direto no Google Agenda não existem como compromissos do Hub.
 * A cada ciclo, consulta a Agenda Jurídica de hoje e amanhã e cria no sininho o
 * lembrete de 30 minutos antes (o banco decide o momento e evita repetição).
 * Uma falha aqui não impede o envio dos demais avisos.
 */
async function lembretesEventosGoogle(banco: ReturnType<typeof bancoAgendaPush>) {
  try {
    const { carregarAgendaJuridica } = await import("./google-calendar.server");
    const { relogioSP, somarDias } = await import("./prazos");
    const hoje = relogioSP(new Date()).dia;
    const r = await carregarAgendaJuridica(
      { inicio: hoje, fim: somarDias(hoje, 2) },
      {
        verificarMembro: async () => true,
        env: process.env,
        fetcher: (entrada, opcoes) => fetch(entrada, opcoes),
      },
    );
    if (!r.ok) {
      console.warn("[alertas] agenda Google indisponível", r.codigo);
      return;
    }
    const eventos = eventosParaLembrete(r.eventos, hoje);
    if (!eventos.length) return;
    const { error } = await banco.rpc("hub_push_lembretes_google", { p_eventos: eventos });
    if (error) console.warn("[alertas] lembretes do Google", error.code);
  } catch (e) {
    console.warn("[alertas] lembretes do Google", e instanceof Error ? e.name : "erro");
  }
}

export async function enviarLembretesAgenda() {
  const conf = configuracaoPush();
  if (!conf) return new Response("Notificações aguardam configuração.", { status: 503 });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const banco = bancoAgendaPush(supabaseAdmin);
  await lembretesEventosGoogle(banco);
  const { data, error } = await banco.rpc("hub_push_reservar");
  if (error) return new Response("Não foi possível consultar lembretes.", { status: 503 });
  let falhas = 0;
  let enviados = 0;
  let autenticacaoRecusada = false;
  const envios = data ?? [];
  for (let i = 0; i < envios.length; i += 10) {
    await Promise.all(
      envios.slice(i, i + 10).map(async (envio) => {
        let resultado = "rejeitado";
        try {
          const req = await requisicaoPush(envio, conf);
          if (req) {
            const validade = await banco.rpc("hub_push_ainda_valido", {
              p_id: envio.id,
              p_token: envio.token,
              p_usuario: envio.usuario_id,
            });
            if (validade.error) falhas++;
            if (!validade.data || validade.error) return;
            const r = await fetch(req.url, { ...req.init, signal: AbortSignal.timeout(6500) });
            void r.body?.cancel().catch(() => {});
            if (r.ok) {
              resultado = "enviado";
              enviados++;
            }
            else if (r.status === 404 || r.status === 410) resultado = "expirado";
            else if (r.status === 401 || r.status === 403 || r.status === 429 || r.status >= 500) {
              falhas++;
              autenticacaoRecusada ||= r.status === 401 || r.status === 403;
              return;
            }
          }
        } catch (e) {
          console.warn("[alertas] falha ao enviar", e instanceof Error ? e.name : "erro");
          falhas++;
          return;
        }
        const { error: erro } = await banco.rpc("hub_push_finalizar", {
          p_id: envio.id,
          p_token: envio.token,
          p_resultado: resultado,
        });
        if (erro) falhas++;
      }),
    );
  }
  if (!autenticacaoRecusada) {
    const { error: erro } = await banco.rpc("agenda_push_registrar_ciclo", {});
    if (erro) return new Response("Não foi possível registrar o envio.", { status: 503 });
  }
  return Response.json({ verificados: envios.length, enviados, falhas }, { status: falhas ? 503 : 200 });
}
