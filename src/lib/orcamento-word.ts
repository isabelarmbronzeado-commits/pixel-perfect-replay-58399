import { moeda } from "./financeiro";
import type { DadosPdf } from "./orcamento-pdf";
import {
  CONDICOES_ORCAMENTO,
  DESPESAS_ORCAMENTO,
  explicarHonorarios,
  REFERENCIA_ORCAMENTO,
} from "./orcamentos";

type OrcamentoWord = Extract<DadosPdf, { tipo: "contratual" }>;
export type MotorZip = new () => {
  file: (nome: string, conteudo: string) => unknown;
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
type Estilo = "Normal" | "Title" | "Heading1" | "Escritorio" | "Valor" | "Detalhe";
function paragrafo(conteudo: string, estilo: Estilo = "Normal") {
  const texto = conteudo
    .split(/\r\n|\r|\n/)
    .map((linha) => `<w:t xml:space="preserve">${xml(linha)}</w:t>`)
    .join("<w:br/>");
  return `<w:p><w:pPr><w:pStyle w:val="${estilo}"/></w:pPr><w:r>${texto}</w:r></w:p>`;
}
const estilos = `${XML}<w:styles xmlns:w="${W}">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="182235"/><w:sz w:val="23"/><w:lang w:val="pt-BR"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Escritorio">
    <w:name w:val="Escritório"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="270"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="633E35"/><w:sz w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
    <w:pPr><w:keepNext/><w:spacing w:after="90"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="000000"/><w:sz w:val="51"/></w:rPr>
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

export async function montarOrcamentoWord(dados: OrcamentoWord, zip: MotorZip) {
  const { identificacao: ident, servico, resultado, emitidoEm } = dados;
  const data = emitidoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const corpo = [
    paragrafo("Bronzeado Advocacia", "Escritorio"),
    paragrafo("Orçamento de honorários", "Title"),
    paragrafo(`Emissão: ${data}`, "Detalhe"),
    ident.cliente.trim() ? paragrafo(`Cliente: ${ident.cliente.trim()}`) : "",
    ident.profissional.trim()
      ? paragrafo(`Profissional responsável: ${ident.profissional.trim()}`)
      : "",
    ident.oab.trim() ? paragrafo(`Inscrição OAB/UF: ${ident.oab.trim()}`) : "",
    resultado.alertas.length
      ? paragrafo("Estimativa preliminar, sujeita à revisão do escritório.", "Detalhe")
      : "",
    paragrafo("Serviço e escopo", "Heading1"),
    paragrafo(servico.servico),
    paragrafo("Honorários estimados", "Heading1"),
    paragrafo(moeda(resultado.sugerido), "Valor"),
    paragrafo(explicarHonorarios(dados)),
    paragrafo(REFERENCIA_ORCAMENTO, "Detalhe"),
    paragrafo("Condições e forma de pagamento", "Heading1"),
    paragrafo(CONDICOES_ORCAMENTO),
    paragrafo(DESPESAS_ORCAMENTO),
  ].join("");
  const arquivo = new zip();
  arquivo.file(
    "[Content_Types].xml",
    `${XML}<Types xmlns="${TIPOS}">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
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
    `${XML}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
  );
  arquivo.file("word/styles.xml", estilos);
  arquivo.file(
    "word/document.xml",
    `${XML}<w:document xmlns:w="${W}"><w:body>${corpo}<w:sectPr>
    <w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1224" w:bottom="1080" w:left="1224" w:header="500" w:footer="500" w:gutter="0"/>
  </w:sectPr></w:body></w:document>`,
  );
  return arquivo.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

export async function baixarOrcamentoWord(dados: OrcamentoWord) {
  const bytes = await montarOrcamentoWord(dados, await carregarZip());
  const url = URL.createObjectURL(new Blob([bytes], { type: MIME_WORD }));
  const link = document.createElement("a");
  link.href = url;
  const data = dados.emitidoEm.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  link.download = `orcamento-honorarios-${data}.docx`;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
