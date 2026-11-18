import {
  createDecipheriv,
  createECDH,
  createPublicKey,
  hkdfSync,
  randomBytes,
  verify,
} from "node:crypto";
import { describe, expect, it } from "vitest";
import { requisicaoPush } from "./agenda-push.server";
import {
  conteudoPush,
  eventosParaLembrete,
  urlPush,
  validadePush,
  type EnvioAgendaPush,
} from "./agenda-push";

describe("Notificações de compromissos", () => {
  it("cifra a mensagem para o dispositivo e assina o pedido para o serviço de push", async () => {
    const servidor = createECDH("prime256v1");
    const publica = servidor.generateKeys();
    const dispositivo = createECDH("prime256v1");
    const devicePub = dispositivo.generateKeys();
    const auth = randomBytes(16);
    const conf = {
      publica: publica.toString("base64url"),
      privada: servidor.getPrivateKey().toString("hex").padStart(64, "0"),
      contato: "mailto:teste@example.com",
    };
    const tag = "10000000-0000-4000-8000-000000000001";
    const req = await requisicaoPush(
      {
        id: tag,
        token: "reserva",
        usuario_id: "privado",
        endpoint: "https://fcm.googleapis.com/fcm/send/teste",
        p256dh: devicePub.toString("base64url"),
        segredo: auth.toString("base64url"),
        notificacao_id: tag,
        tipo: "lembrete",
        assunto: "compromisso",
        alvo: "20000000-0000-4000-8000-000000000002",
        audiencia: true,
        dia_inteiro: false,
        minutos: 30,
      },
      { ...conf, privada: Buffer.from(conf.privada, "hex").toString("base64url") },
    );
    if (!req) throw new Error("Pedido ausente");
    const header = req.init.headers.Authorization;
    const [, token] = /^vapid t=([^,]+), k=/.exec(header)!;
    const [alg, claims, assinatura] = token!.split(".");
    const pub = createPublicKey({
      key: {
        kty: "EC",
        crv: "P-256",
        x: publica.subarray(1, 33).toString("base64url"),
        y: publica.subarray(33).toString("base64url"),
      },
      format: "jwk",
    });
    expect(
      verify(
        "sha256",
        Buffer.from(`${alg}.${claims}`),
        { key: pub, dsaEncoding: "ieee-p1363" },
        Buffer.from(assinatura!, "base64url"),
      ),
    ).toBe(true);
    expect(JSON.parse(Buffer.from(claims!, "base64url").toString())).toMatchObject({
      aud: "https://fcm.googleapis.com",
      sub: conf.contato,
    });

    const body = Buffer.from(req.init.body);
    const salt = body.subarray(0, 16);
    expect(body.readUInt32BE(16)).toBe(4096);
    expect(body[20]).toBe(65);
    const senderPub = body.subarray(21, 86);
    const shared = dispositivo.computeSecret(senderPub);
    const ikm = hkdfSync(
      "sha256",
      shared,
      auth,
      Buffer.concat([Buffer.from("WebPush: info\0"), devicePub, senderPub]),
      32,
    );
    const cek = hkdfSync("sha256", Buffer.from(ikm), salt, "Content-Encoding: aes128gcm\0", 16);
    const iv = hkdfSync("sha256", Buffer.from(ikm), salt, "Content-Encoding: nonce\0", 12);
    const aes = createDecipheriv("aes-128-gcm", Buffer.from(cek), Buffer.from(iv));
    aes.setAuthTag(body.subarray(-16));
    const payload = Buffer.concat([aes.update(body.subarray(86, -16)), aes.final()]);
    expect(payload.at(-1)).toBe(2);
    expect(JSON.parse(payload.subarray(0, -1).toString())).toEqual({
      tag,
      tipo: "lembrete",
      assunto: "compromisso",
      alvo: "20000000-0000-4000-8000-000000000002",
      audiencia: true,
      diaInteiro: false,
      minutos: 30,
    });
  });

  it("o pedido ao serviço de push não usa opções que o servidor rejeita", async () => {
    const servidor = createECDH("prime256v1");
    const publica = servidor.generateKeys();
    const dispositivo = createECDH("prime256v1");
    const req = await requisicaoPush(envio({ endpoint: "https://web.push.apple.com/x", p256dh: dispositivo.generateKeys().toString("base64url") }), {
      publica: publica.toString("base64url"),
      privada: servidor.getPrivateKey().toString("base64url"),
      contato: "mailto:teste@example.com",
    });
    expect(req?.init.redirect).toBe("manual");
  });

  it("o alerta não leva título nem nome de cliente para a tela bloqueada", () => {
    const c = conteudoPush(envio({ tipo: "adicao", assunto: "processo" }));
    expect(Object.keys(c).sort()).toEqual(
      ["alvo", "assunto", "audiencia", "diaInteiro", "minutos", "tag", "tipo"].sort(),
    );
    expect(c.tipo).toBe("adicao");
    expect(c.assunto).toBe("processo");
  });

  it("o lembrete de 30 minutos continua válido até o compromisso começar", () => {
    expect(validadePush(envio({ tipo: "lembrete", minutos: 30 }))).toBe(1800);
    expect(validadePush(envio({ tipo: "lembrete", minutos: 0 }))).toBe(60);
    expect(validadePush(envio({ tipo: "adicao", minutos: 0 }))).toBe(43200);
  });

  it("só aceita serviços reconhecidos de notificação por HTTPS", () => {
    expect(urlPush("https://web.push.apple.com/abc")).not.toBeNull();
    expect(urlPush("https://fcm.googleapis.com:1234/teste")).toBeNull();
    expect(urlPush("https://fcm.googleapis.com.exemplo.test/teste")).toBeNull();
    expect(urlPush("http://fcm.googleapis.com/teste")).toBeNull();
  });
});

function envio(extra: Partial<EnvioAgendaPush> = {}): EnvioAgendaPush {
  return {
    id: "10000000-0000-4000-8000-000000000001",
    token: "t",
    usuario_id: "u",
    endpoint: "https://fcm.googleapis.com/fcm/send/x",
    p256dh: "",
    segredo: randomBytes(16).toString("base64url"),
    notificacao_id: "10000000-0000-4000-8000-000000000003",
    tipo: "lembrete",
    assunto: "compromisso",
    alvo: "20000000-0000-4000-8000-000000000002",
    audiencia: false,
    dia_inteiro: false,
    minutos: 30,
    ...extra,
  };
}

describe("Lembretes de eventos criados direto no Google", () => {
  const base = {
    id: "10000000-0000-4000-8000-000000000001",
    token: "t",
    usuario_id: "u",
    endpoint: "https://fcm.googleapis.com/fcm/send/x",
    p256dh: "p",
    segredo: "s",
    notificacao_id: "10000000-0000-4000-8000-000000000001",
    tipo: "lembrete",
    audiencia: false,
    dia_inteiro: false,
    minutos: 30,
  };
  it("abre o evento do Google no Hub sem levar o título para a tela bloqueada", () => {
    const c = conteudoPush({ ...base, assunto: "google", alvo: "7jc5j3e5bsaa4bu449kd30q3p6" });
    expect(c).toMatchObject({ assunto: "google", alvo: "7jc5j3e5bsaa4bu449kd30q3p6" });
    expect(JSON.stringify(c)).not.toContain("titulo");
  });
  it("envia ao banco só eventos de hoje em diante, sem descrição ou local", () => {
    const lista = eventosParaLembrete(
      [
        { id: "ontem", titulo: "A", inicio_data: "2026-11-17", inicio_hora: "10:00", dia_inteiro: false },
        { id: "hoje", titulo: "B", inicio_data: "2026-11-18", inicio_hora: "14:00", dia_inteiro: false },
        { id: "diaTodo", titulo: "C", inicio_data: "2026-11-18", inicio_hora: null, dia_inteiro: true },
      ],
      "2026-11-18",
    );
    expect(lista.map((e) => e.id)).toEqual(["hoje", "diaTodo"]);
    expect(Object.keys(lista[0]!).sort()).toEqual(
      ["dia_inteiro", "id", "inicio_data", "inicio_hora", "titulo"].sort(),
    );
  });
});
