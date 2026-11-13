import { moeda } from "./financeiro";
import { detalharMemoria, type DadosPdf } from "./orcamento-pdf";
import {
  CONDICOES_ORCAMENTO,
  DESPESAS_ORCAMENTO,
  explicarHonorarios,
  REFERENCIA_ORCAMENTO,
} from "./orcamentos";

type OrcamentoWord = Extract<DadosPdf, { tipo: "contratual" }>;
export type MotorZip = new () => {
  file: (nome: string, conteudo: string | Uint8Array) => unknown;
  generateAsync: (opcoes: { type: "arraybuffer"; compression: "DEFLATE" }) => Promise<ArrayBuffer>;
};

const MIME_WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const RELS = "http://schemas.openxmlformats.org/package/2006/relationships";
const TIPOS = "http://schemas.openxmlformats.org/package/2006/content-types";
let carregando: Promise<MotorZip> | undefined;

function carregarZip() {
  const global = window as Window & { JSZip?: MotorZip };
  if (global.JSZip) return Promise.resolve(global.JSZip);
  carregando ??= new Promise<MotorZip>((resolve, reject) => {
    const script = document.createElement("script");
    const timer = setTimeout(falha, 15000);
    function falha() {
      clearTimeout(timer);
      script.remove();
      carregando = undefined;
      reject(new Error("Não foi possível carregar a exportação para Word. Tente novamente."));
    }
    script.src = "/vendor/jszip-3.10.1.min.js";
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      if (global.JSZip) resolve(global.JSZip);
      else falha();
    };
    script.onerror = falha;
    document.head.appendChild(script);
  });
  return carregando;
}

function xml(valor: string) {
  return valor
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
type Estilo = "Normal" | "Title" | "Heading1" | "Marca" | "Advocacia" | "Valor" | "Detalhe";
function paragrafo(conteudo: string, estilo: Estilo = "Normal") {
  const texto = conteudo
    .split(/\r\n|\r|\n/)
    .map((linha) => `<w:t xml:space="preserve">${xml(linha)}</w:t>`)
    .join("<w:br/>");
  return `<w:p><w:pPr><w:pStyle w:val="${estilo}"/></w:pPr><w:r>${texto}</w:r></w:p>`;
}
const estilos = `${XML}<w:styles xmlns:w="${W}">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/><w:ind w:left="840" w:right="840"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="182235"/><w:sz w:val="23"/><w:lang w:val="pt-BR"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Marca">
    <w:name w:val="Marca"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="55" w:line="240" w:lineRule="auto"/><w:ind w:left="840" w:right="0"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="56"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Advocacia">
    <w:name w:val="Advocacia"/><w:basedOn w:val="Marca"/><w:pPr><w:spacing w:after="0"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b w:val="0"/><w:sz w:val="20"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
    <w:pPr><w:keepNext/><w:spacing w:before="190" w:after="140" w:line="240" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:color w:val="3D010B"/><w:sz w:val="44"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
    <w:pPr><w:keepNext/><w:spacing w:before="240" w:after="70"/><w:outlineLvl w:val="0"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="27"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Valor">
    <w:name w:val="Valor dos honorários"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="100"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="633E35"/><w:sz w:val="42"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Detalhe">
    <w:name w:val="Detalhe"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr>
    <w:rPr><w:color w:val="4B5563"/><w:sz w:val="21"/></w:rPr>
  </w:style>
</w:styles>`;

// A faixa ocupa toda a largura do A4. Os recuos dos estilos alinham o corpo à marca.
const LARGURA_A4 = 11906;
function cabecalho(temLogo: boolean) {
  const larguraMarca = 9106;
  const larguraLogo = LARGURA_A4 - larguraMarca;
  const larguraOriginalEmu = 1003300; // 79 pt antes do recorte da transparência à direita
  const larguraEmu = Math.round(larguraOriginalEmu * 0.9);
  const alturaEmu = Math.round((larguraOriginalEmu * 1132) / 1389);
  const logo = temLogo
    ? `<w:r><w:drawing><wp:inline>
      <wp:extent cx="${larguraEmu}" cy="${alturaEmu}"/><wp:docPr id="1" name="Logotipo Bronzeado Advocacia"/>
      <a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
        <pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="bronzeado-logo.png"/><pic:cNvPicPr/></pic:nvPicPr>
        <pic:blipFill><a:blip r:embed="rIdLogo"/><a:srcRect r="10000"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
        <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${larguraEmu}" cy="${alturaEmu}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>
      </a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
    : "";
  return `<w:tbl><w:tblPr><w:tblW w:w="${LARGURA_A4}" w:type="dxa"/><w:jc w:val="left"/>
    <w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar>
    </w:tblPr><w:tblGrid><w:gridCol w:w="${larguraMarca}"/><w:gridCol w:w="${larguraLogo}"/></w:tblGrid>
    <w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="1715" w:hRule="atLeast"/></w:trPr>
    <w:tc><w:tcPr><w:tcW w:w="${larguraMarca}" w:type="dxa"/><w:shd w:val="clear" w:fill="0F1F3B"/>
    <w:tcMar><w:top w:w="225" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/></w:tcPr>
    ${paragrafo("Bronzeado", "Marca")}${paragrafo("ADVOCACIA", "Advocacia")}</w:tc>
    <w:tc><w:tcPr><w:tcW w:w="${larguraLogo}" w:type="dxa"/><w:shd w:val="clear" w:fill="0F1F3B"/>
    <w:tcMar><w:top w:w="90" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/></w:tcPr>
    <w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0"/><w:jc w:val="right"/></w:pPr>${logo}</w:p></w:tc></w:tr></w:tbl>`;
}

export async function montarOrcamentoWord(dados: OrcamentoWord, zip: MotorZip, logo?: Uint8Array) {
  const { identificacao: ident, servico, resultado, emitidoEm } = dados;
  const data = emitidoEm.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
  const interno = dados.destino === "interno";
  const conteudo = interno
    ? [
        paragrafo("Uso interno do escritório", "Detalhe"),
        paragrafo("Valor de referência para o orçamento", "Heading1"),
        paragrafo(moeda(resultado.sugerido), "Valor"),
        ...detalharMemoria(dados).map((bloco) => {
          if (bloco.tipo === "linha") return paragrafo(`${bloco.rotulo}: ${bloco.valor}`);
          if (bloco.tipo === "secao") return paragrafo(bloco.texto, "Heading1");
          return paragrafo(bloco.texto, bloco.tipo === "detalhe" ? "Detalhe" : "Normal");
        }),
      ]
    : [
        paragrafo("Serviço e escopo", "Heading1"),
        paragrafo(servico.servico),
        paragrafo("Honorários estimados", "Heading1"),
        paragrafo(moeda(resultado.sugerido), "Valor"),
        paragrafo(explicarHonorarios(dados)),
        paragrafo(REFERENCIA_ORCAMENTO, "Detalhe"),
        paragrafo("Condições e forma de pagamento", "Heading1"),
        paragrafo(CONDICOES_ORCAMENTO),
        paragrafo(DESPESAS_ORCAMENTO),
      ];
  const corpo = [
    cabecalho(Boolean(logo)),
    paragrafo(interno ? "Memória de cálculo" : "Orçamento de honorários", "Title"),
    paragrafo(`Emissão: ${data} - Horário de São Paulo`, "Detalhe"),
    ident.cliente.trim() ? paragrafo(`Cliente: ${ident.cliente.trim()}`) : "",
    ident.profissional.trim()
      ? paragrafo(`Profissional responsável: ${ident.profissional.trim()}`)
      : "",
    ident.oab.trim() ? paragrafo(`Inscrição OAB/UF: ${ident.oab.trim()}`) : "",
    ...conteudo,
  ].join("");
  const arquivo = new zip();
  arquivo.file(
    "[Content_Types].xml",
    `${XML}<Types xmlns="${TIPOS}">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Default Extension="png" ContentType="image/png"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  </Types>`,
  );
  arquivo.file(
    "_rels/.rels",
    `${XML}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  arquivo.file(
    "word/_rels/document.xml.rels",
    `${XML}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/>${logo ? `<Relationship Id="rIdLogo" Type="${R}/image" Target="media/bronzeado-logo.png"/>` : ""}</Relationships>`,
  );
  if (logo) arquivo.file("word/media/bronzeado-logo.png", logo);
  arquivo.file("word/styles.xml", estilos);
  arquivo.file(
    "word/document.xml",
    `${XML}<w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${corpo}<w:sectPr>
    <w:pgSz w:w="${LARGURA_A4}" w:h="16838"/><w:pgMar w:top="0" w:right="0" w:bottom="1080" w:left="0" w:header="0" w:footer="500" w:gutter="0"/>
  </w:sectPr></w:body></w:document>`,
  );
  return arquivo.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

export async function baixarOrcamentoWord(dados: OrcamentoWord) {
  const [zip, logo] = await Promise.all([
    carregarZip(),
    fetch("/images/bronzeado-logo-transparente.png")
      .then(async (resposta) =>
        resposta.ok && resposta.headers.get("content-type")?.includes("image/png")
          ? new Uint8Array(await resposta.arrayBuffer())
          : undefined,
      )
      .catch(() => undefined),
  ]);
  const bytes = await montarOrcamentoWord(dados, zip, logo);
  const url = URL.createObjectURL(new Blob([bytes], { type: MIME_WORD }));
  const link = document.createElement("a");
  link.href = url;
  const data = dados.emitidoEm.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const nome = dados.destino === "interno" ? "memoria-de-calculo" : "orcamento-honorarios";
  link.download = `${nome}-${data}.docx`;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
