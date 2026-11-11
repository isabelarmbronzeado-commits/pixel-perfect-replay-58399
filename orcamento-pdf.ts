import { lerCentavos, moeda } from "./financeiro";
import {
  decimal100,
  precisaBaseEconomica,
  usaPercentualContratual,
  type EntradaOrcamento,
  type Orcamento,
  type ServicoOAB,
} from "./orcamentos";
export const AVISO_ETICO =
  "A cobrança abaixo dos mínimos aplicáveis da tabela seccional caracteriza aviltamento de honorários e pode ensejar responsabilização ético-disciplinar. Devem ser observadas as condições e exceções previstas nas normas da OAB. Fundamentos: art. 48, § 6º, do Código de Ética e Disciplina da OAB e art. 3º da Resolução OAB/PB 04/2024/CP.";
export type IdentificacaoPdf = { cliente: string; profissional: string; oab: string };
export type DestinoPdfContratual = "cliente" | "interno";
export type DadosPdf = { identificacao: IdentificacaoPdf; emitidoEm: Date } & (
  | {
      tipo: "contratual";
      destino?: DestinoPdfContratual;
      entrada: EntradaOrcamento;
      resultado: Orcamento;
      servico: ServicoOAB;
    }
  | { tipo: "sucumbencial"; base: string; tipoBase: string; percentual: string; valor: number }
);
type Cor = unknown;
type Fonte = { widthOfTextAtSize: (texto: string, size: number) => number };
type Imagem = { width: number; height: number };
type Pagina = {
  drawText: (
    texto: string,
    opcoes: { x: number; y: number; size: number; font: Fonte; color: Cor },
  ) => void;
  drawRectangle: (opcoes: {
    x: number;
    y: number;
    width: number;
    height: number;
    color: Cor;
  }) => void;
  drawLine: (opcoes: {
    start: { x: number; y: number };
    end: { x: number; y: number };
    thickness: number;
    color: Cor;
  }) => void;
  drawImage: (
    imagem: Imagem,
    opcoes: { x: number; y: number; width: number; height: number },
  ) => void;
};
type Documento = {
  addPage: (tamanho: [number, number]) => Pagina;
  getPages: () => Pagina[];
  embedFont: (fonte: string) => Promise<Fonte>;
  embedPng: (bytes: Uint8Array) => Promise<Imagem>;
  setTitle: (s: string) => void;
  setAuthor: (s: string) => void;
  setSubject: (s: string) => void;
  setCreationDate: (d: Date) => void;
  save: () => Promise<Uint8Array>;
};
export type MotorPdf = {
  PDFDocument: { create: () => Promise<Documento> };
  StandardFonts: { Helvetica: string; HelveticaBold: string; TimesRomanBold: string };
  rgb: (r: number, g: number, b: number) => Cor;
};
let carregando: Promise<MotorPdf> | null = null;
export function carregarMotorPdf(): Promise<MotorPdf> {
  const global = window as unknown as { PDFLib?: MotorPdf };
  if (global.PDFLib) return Promise.resolve(global.PDFLib);
  if (carregando) return carregando;
  carregando = new Promise<MotorPdf>((resolve, reject) => {
    const script = document.createElement("script");
    const timer = setTimeout(() => falhar(), 20000);
    function falhar() {
      clearTimeout(timer);
      script.remove();
      carregando = null;
      reject(
        new Error(
          "Não foi possível carregar o gerador de PDF. Confira se a pasta public/vendor foi enviada ao GitHub e tente novamente.",
        ),
      );
    }
    script.src = "/vendor/pdf-lib-1.17.1.min.js";
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      if (global.PDFLib) resolve(global.PDFLib);
      else falhar();
    };
    script.onerror = falhar;
    document.head.appendChild(script);
  });
  return carregando;
}
function explicarHonorarios({
  entrada,
  resultado,
  servico,
}: Extract<DadosPdf, { tipo: "contratual" }>) {
  const base = lerCentavos(entrada.base);
  const formatarPercentual = (valor: number) =>
    valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";

  if (resultado.sugerido === resultado.piso) {
    if (resultado.manual)
      return "O valor segue o mínimo conferido para as condições deste serviço.";
    if (servico.percentualMinimo && resultado.piso === resultado.pisoPercentual && base) {
      return `O valor corresponde ao percentual mínimo de ${formatarPercentual(servico.percentualMinimo)} aplicado sobre ${moeda(base)}.`;
    }
    return entrada.ano === "2024"
      ? "O valor segue o mínimo fixo indicado na tabela para este serviço."
      : `O valor segue o mínimo fixo da tabela, atualizado pelo IPCA para ${entrada.ano}.`;
  }
  const percentual = decimal100(entrada.percentual, 100);
  if (base && percentual && resultado.sugerido === resultado.percentual) {
    return `O valor corresponde ao percentual adotado neste orçamento, de ${formatarPercentual(percentual / 100)} sobre ${moeda(base)}.`;
  }
  return "O valor foi calculado com base no trabalho estimado para este serviço.";
}
export async function montarOrcamentoPdf(dados: DadosPdf, motor: MotorPdf, logo?: Uint8Array) {
  const doc = await motor.PDFDocument.create();
  const normal = await doc.embedFont(motor.StandardFonts.Helvetica);
  const negrito = await doc.embedFont(motor.StandardFonts.HelveticaBold);
  const titulo = await doc.embedFont(motor.StandardFonts.TimesRomanBold);
  const azul = motor.rgb(0.06, 0.12, 0.23),
    vinho = motor.rgb(0.24, 0.004, 0.043),
    cinza = motor.rgb(0.34, 0.38, 0.43),
    claro = motor.rgb(0.96, 0.95, 0.94),
    branco = motor.rgb(1, 1, 1);
  let imagem: Imagem | null = null;
  if (logo) {
    try {
      imagem = await doc.embedPng(logo);
    } catch {
      /* Identidade textual permanece se a imagem não estiver disponível. */
    }
  }
  const paraCliente = dados.tipo === "contratual" && dados.destino !== "interno";
  const tipo =
    dados.tipo === "sucumbencial"
      ? "Estimativa de sucumbência"
      : paraCliente
        ? "Orçamento de honorários"
        : "Memória de cálculo";

  doc.setTitle(`${tipo} - Bronzeado Advocacia`);
  doc.setAuthor(dados.identificacao.profissional.trim() || "Bronzeado Advocacia");
  doc.setSubject(
    paraCliente
      ? "Orçamento de serviços jurídicos"
      : "Memória de cálculo e referências de honorários",
  );
  doc.setCreationDate(dados.emitidoEm);
  const data = dados.emitidoEm.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  const margem = 42,
    largura = 511;
  let pagina: Pagina;
  let y = 0;
  function texto(s: string) {
    const n = s
      .normalize("NFC")
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/\u00a0/g, " ")
      .replace(/×/g, "x")
      .replace(/[\t\r]/g, " ");
    try {
      normal.widthOfTextAtSize(n.replace(/\n/g, " "), 10);
    } catch {
      throw new Error(
        "Há caracteres não compatíveis com o PDF. Retire emojis ou símbolos especiais dos dados opcionais e tente novamente.",
      );
    }
    return n;
  }
  function novaPagina() {
    pagina = doc.addPage([595.28, 841.89]);
    pagina.drawRectangle({ x: 0, y: 738, width: 595.28, height: 104, color: azul });
    pagina.drawText("Bronzeado", { x: margem, y: 793, size: 26, font: titulo, color: branco });
    pagina.drawText("ADVOCACIA", { x: margem, y: 773, size: 10, font: normal, color: branco });
    if (imagem)
      pagina.drawImage(imagem, {
        x: 477,
        y: 758,
        width: 76,
        height: Math.min(65, (76 * imagem.height) / imagem.width),
      });
    pagina.drawText(tipo, { x: margem, y: 710, size: 21, font: titulo, color: vinho });
    pagina.drawText(`Emissão: ${data} - Horário de São Paulo`, {
      x: margem,
      y: 690,
      size: 9,
      font: normal,
      color: cinza,
    });
    y = 665;
  }
  function garantir(altura: number) {
    if (y - altura < 65) novaPagina();
  }
  function linhas(s: string, font = normal, size = 10, width = largura): string[] {
    const resultado: string[] = [];
    for (const paragrafo of texto(s).split("\n")) {
      let linha = "";
      for (const palavra of paragrafo.split(/\s+/).filter(Boolean)) {
        const candidato = linha ? `${linha} ${palavra}` : palavra;
        if (font.widthOfTextAtSize(candidato, size) <= width) {
          linha = candidato;
          continue;
        }
        if (linha) {
          resultado.push(linha);
          linha = "";
        }
        for (const letra of palavra) {
          if (font.widthOfTextAtSize(linha + letra, size) > width && linha) {
            resultado.push(linha);
            linha = "";
          }
          linha += letra;
        }
      }
      resultado.push(linha);
    }
    return resultado;
  }
  function paragrafo(s: string, size = 10, font = normal, cor = azul) {
    const bloco = linhas(s, font, size);
    if (bloco.length * (size + 5) + 5 <= 250) garantir(bloco.length * (size + 5) + 5);
    for (const linha of bloco) {
      garantir(size + 5);
      if (linha) pagina.drawText(linha, { x: margem, y, size, font, color: cor });
      y -= size + 5;
    }
    y -= 5;
  }
  function secao(s: string) {
    garantir(105);
    y -= 6;
    paragrafo(s, 12, negrito, vinho);
  }
  function linhaTabela(label: string, valor: string) {
    const ll = linhas(label, normal, 10, 320),
      lv = linhas(valor, negrito, 11, 165);
    const altura = Math.max(ll.length * 15, lv.length * 16) + 14;
    garantir(altura);
    ll.forEach((t, i) =>
      pagina.drawText(t, { x: margem + 8, y: y - 5 - i * 15, size: 10, font: normal, color: azul }),
    );
    lv.forEach((t, i) =>
      pagina.drawText(t, {
        x: margem + largura - 8 - negrito.widthOfTextAtSize(t, 11),
        y: y - 5 - i * 16,
        size: 11,
        font: negrito,
        color: vinho,
      }),
    );
    y -= altura;
    pagina.drawLine({
      start: { x: margem, y: y + 5 },
      end: { x: margem + largura, y: y + 5 },
      thickness: 0.5,
      color: claro,
    });
  }
  function destaque(label: string, valor: number) {
    garantir(90);
    pagina.drawRectangle({ x: margem, y: y - 75, width: largura, height: 78, color: claro });
    pagina.drawText(label, { x: margem + 14, y: y - 18, size: 10, font: negrito, color: cinza });
    let size = 27;
    const money = texto(moeda(valor));
    while (negrito.widthOfTextAtSize(money, size) > largura - 28) size--;
    pagina.drawText(money, { x: margem + 14, y: y - 54, size, font: negrito, color: vinho });
    y -= 94;
  }
  novaPagina();
  const ident = dados.identificacao;
  if (ident.cliente.trim())
    paragrafo(`Cliente / interessado: ${ident.cliente.trim()}`, 10, negrito);
  if (ident.profissional.trim())
    paragrafo(`Profissional responsável: ${ident.profissional.trim()}`);
  if (ident.oab.trim()) paragrafo(`Inscrição profissional informada: ${ident.oab.trim()}`);
  if (paraCliente) {
    const { servico, resultado } = dados;
    if (resultado.alertas.length)
      paragrafo("Estimativa preliminar, sujeita à revisão do escritório.", 10, negrito, vinho);
    destaque("Honorários estimados", resultado.sugerido);
    paragrafo(explicarHonorarios(dados));
    paragrafo(
      "Referência consultada: Tabela de Honorários da OAB/PB (Resolução nº 04/2024/CP).",
      9,
      normal,
      cinza,
    );
    secao("Serviço");
    paragrafo(servico.servico, 11, negrito);
    secao("Condições do orçamento");
    paragrafo("O escopo do serviço e a forma de pagamento serão definidos no contrato.");
    paragrafo(
      "Custas, tributos, deslocamentos e outras despesas não estão incluídos. Recursos e outros atos fora do escopo podem ser orçados à parte.",
    );
  } else if (dados.tipo === "contratual") {
    const { servico: s, entrada: v, resultado: r } = dados;
    paragrafo("Uso interno do escritório", 10, negrito, vinho);
    const usaPercentual = usaPercentualContratual(v.percentual);
    if (r.alertas.length)
      paragrafo(
        "SIMULAÇÃO PARA REVISÃO - confira os alertas antes de apresentar uma proposta final.",
        10,
        negrito,
        vinho,
      );
    destaque("Valor de referência para o orçamento", r.sugerido);
    secao("Serviço e escopo de referência");
    paragrafo(s.servico, 11, negrito);
    if (s.grupo) paragrafo(s.grupo);
    paragrafo(`${s.area}. Referência: página ${s.pagina} do arquivo da tabela OAB/PB.`);
    secao("Piso de referência da OAB/PB");
    linhaTabela(
      r.manual ? "Piso completo conferido manualmente" : "Piso considerado no cálculo",
      moeda(r.piso),
    );
    paragrafo(
      `Referência original (2024): ${s.valorTexto || "sem valor fixo nesta linha"}${s.percentualTexto ? `; percentual mínimo: ${s.percentualTexto}` : ""}${s.maximoTexto ? `; percentual máximo: ${s.maximoTexto}` : ""}.`,
      9,
      normal,
      cinza,
    );
    paragrafo(
      v.ano === "2024"
        ? "Valores originais do PDF de 2024."
        : `Referência calculada para ${v.ano}: recomposição anual pelo IPCA, conforme art. 14 da Resolução OAB/PB 04/2024/CP. IPCA 2024: 4,83%${v.ano === "2026" ? "; IPCA 2025: 4,26%" : ""}. Arredondamento anual em centavos. Não se trata de nova tabela publicada pela OAB.`,
      9,
      normal,
      cinza,
    );
    secao("Memória do orçamento");
    paragrafo(
      `Trabalho previsto: ${v.horas} hora(s) x R$ ${v.valorHora} por hora x fator de complexidade ${v.complexidade}. Os fatores de complexidade são critérios de simulação do escritório.`,
    );
    if (precisaBaseEconomica(v) && v.base.trim()) paragrafo(`Base econômica: R$ ${v.base}.`);
    linhaTabela("Piso fixo de referência", moeda(r.pisoFixo));
    if (s.percentualMinimo)
      linhaTabela("Percentual mínimo aplicado à base", moeda(r.pisoPercentual));
    linhaTabela("Horas e complexidade", moeda(r.trabalho));
    if (usaPercentual)
      linhaTabela(`Percentual contratual pretendido (${v.percentual}%)`, moeda(r.percentual));
    paragrafo(
      usaPercentual
        ? "A estimativa considera o maior valor entre o piso aplicável, o trabalho e o percentual pretendido."
        : "A estimativa considera o maior valor entre o piso aplicável e o trabalho.",
      9,
      normal,
      cinza,
    );
    if (r.alertas.length) {
      secao("Pontos que exigem revisão");
      r.alertas.forEach((a) => paragrafo(`- ${a}`, 9, normal, vinho));
    }
    secao("Honorários mínimos e ética profissional");
    paragrafo(AVISO_ETICO, 9);
    secao("Condições do orçamento");
    paragrafo(
      "Estimativa sujeita à definição do escopo e à formalização contratual. Custas, tributos, deslocamentos e demais despesas não estão incluídos. Recursos, incidentes ou atos não abrangidos podem exigir contratação própria. Este documento não é recibo, contrato assinado nem confirmação de recebimento.",
      9,
      normal,
      cinza,
    );
  } else {
    destaque("Honorários sucumbenciais estimados - valor bruto", dados.valor);
    secao("Base e percentual informados");
    linhaTabela(dados.tipoBase, `R$ ${dados.base}`);
    linhaTabela("Percentual de sucumbência", `${dados.percentual}%`);
    paragrafo(
      "Estimativa matemática, dependente da decisão judicial e do regime aplicável. A base pode ser o valor da condenação, o proveito econômico ou, quando cabível, o valor atualizado da causa. Não inclui juros, atualização monetária, tributos ou divisão entre profissionais.",
    );
    secao("Verba autônoma");
    paragrafo(
      "A sucumbência é apresentada separadamente dos honorários contratuais. Este resultado não representa desconto automático do crédito do cliente nem recebimento confirmado.",
    );
    secao("Referência da OAB para contratação");
    paragrafo(
      "O piso contratual da tabela OAB/PB não foi aplicado automaticamente à sucumbência desta estimativa, que deve observar a decisão e as regras do processo.",
      9,
    );
    paragrafo(AVISO_ETICO, 9);
  }
  if (!paraCliente) {
    secao("Fontes normativas");
    paragrafo(
      "Resolução OAB/PB 04/2024/CP, aprovada em 11/06/2024 e republicada em 02/12/2024: https://diario.oab.org.br/pages/materia/849341",
      8,
      normal,
      cinza,
    );
    paragrafo(
      "Código de Ética e Disciplina da OAB, art. 48, § 6º: https://www.oab.org.br/leisnormas/legislacao/resolucoes/02-2015",
      8,
      normal,
      cinza,
    );
    if (dados.tipo === "sucumbencial")
      paragrafo(
        "Sucumbência: art. 85 do Código de Processo Civil. A decisão judicial e o regime do caso prevalecem.",
        8,
        normal,
        cinza,
      );
  }
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    p.drawLine({
      start: { x: margem, y: 43 },
      end: { x: margem + largura, y: 43 },
      thickness: 0.6,
      color: cinza,
    });
    p.drawText("Bronzeado Advocacia | Documento gerado pelo hub", {
      x: margem,
      y: 28,
      size: 8,
      font: normal,
      color: cinza,
    });
    p.drawText(`${i + 1} / ${paginas.length}`, {
      x: 520,
      y: 28,
      size: 8,
      font: normal,
      color: cinza,
    });
  });
  return doc.save();
}
export async function baixarOrcamentoPdf(dados: DadosPdf) {
  const motor = await carregarMotorPdf();
  let logo: Uint8Array | undefined;
  try {
    const r = await fetch("/images/bronzeado-logo-transparente.png");
    if (r.ok) logo = new Uint8Array(await r.arrayBuffer());
  } catch {
    /* PDF continua disponível com a identidade textual. */
  }
  const bytes = await montarOrcamentoPdf(dados, motor, logo);
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  const nome =
    dados.tipo === "sucumbencial"
      ? "estimativa-sucumbencia"
      : dados.destino === "interno"
        ? "memoria-calculo-interna"
        : "orcamento-honorarios";
  a.download = `${nome}-${dados.emitidoEm.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}.pdf`;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
