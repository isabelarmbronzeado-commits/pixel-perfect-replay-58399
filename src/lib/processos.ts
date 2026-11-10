import type { Enums, Tables } from "@/integrations/supabase/types";

export type Processo = Omit<Tables<"processos">, "proprietario_id"> & {
  proprietario_id?: string;
  participantes?: string[];
  profiles: { nome_completo: string; email: string } | null;
  processo_clientes: { cliente_id: string; clientes: { nome: string } | null }[];
};
export type StatusProcesso = Enums<"status_processo">;
export const STATUS: Record<StatusProcesso, string> = {
  em_analise: "Em análise",
  em_andamento: "Em andamento",
  suspenso: "Suspenso",
  concluido: "Concluído",
  encerrado: "Encerrado",
};
export const estaArquivado = (p: Pick<Processo, "status" | "arquivado">) =>
  p.arquivado || p.status === "concluido" || p.status === "encerrado";
export const normalizarBusca = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export type Filtros = {
  busca: string;
  cliente: string;
  responsavel: string;
  area: string;
  status: string;
};
export const filtrosVazios: Filtros = {
  busca: "",
  cliente: "",
  responsavel: "",
  area: "",
  status: "",
};
export function filtrarProcessos(processos: Processo[], filtros: Filtros, arquivados: boolean) {
  const termo = normalizarBusca(filtros.busca);
  return processos.filter((p) => {
    const nomes = p.processo_clientes.map((v) => v.clientes?.nome ?? "").join(" ");
    return (
      estaArquivado(p) === arquivados &&
      (!termo ||
        normalizarBusca([p.numero, p.titulo, p.parte_contraria, nomes].join(" ")).includes(
          termo,
        )) &&
      (!filtros.cliente || p.processo_clientes.some((v) => v.cliente_id === filtros.cliente)) &&
      (!filtros.responsavel || p.responsavel_id === filtros.responsavel) &&
      (!filtros.area || p.area === filtros.area) &&
      (!filtros.status || p.status === filtros.status)
    );
  });
}
export type FormProcesso = {
  titulo: string;
  numero: string;
  area: string;
  tribunal: string;
  vara: string;
  parte_contraria: string;
  responsavel_id: string;
  status: StatusProcesso;
  data_distribuicao: string;
  valor_causa: string;
  observacoes: string;
  clientes: string[];
};
export function formularioProcesso(p?: Processo): FormProcesso {
  return {
    titulo: p?.titulo ?? "",
    numero: p?.numero ?? "",
    area: p?.area ?? "",
    tribunal: p?.tribunal ?? "",
    vara: p?.vara ?? "",
    parte_contraria: p?.parte_contraria ?? "",
    responsavel_id: p?.responsavel_id ?? "",
    status: p?.status ?? "em_andamento",
    data_distribuicao: p?.data_distribuicao ?? "",
    valor_causa: p?.valor_causa?.toString() ?? "",
    observacoes: p?.observacoes ?? "",
    clientes: p?.processo_clientes.map((v) => v.cliente_id) ?? [],
  };
}
export function validarProcesso(v: FormProcesso): string | null {
  if (!v.titulo.trim()) return "Informe o título ou a identificação interna do processo.";
  if (!v.clientes.length) return "Selecione pelo menos um cliente.";
  if (
    v.valor_causa &&
    (!Number.isFinite(Number(v.valor_causa)) ||
      Number(v.valor_causa) < 0 ||
      Number(v.valor_causa) > 999999999999.99)
  )
    return "Informe um valor da causa válido, igual ou maior que zero.";
  if (!Object.hasOwn(STATUS, v.status)) return "Selecione um status válido.";
  return null;
}
export function erroSalvarProcesso(e: unknown): string {
  const code = (e as { code?: string })?.code;
  if (code === "PGRST202" || code === "42883")
    return "Falta instalar a atualização do banco de dados (salvar_processo_hub). Nenhuma alteração foi salva.";
  if (code === "42501") return "Sua conta não tem permissão para salvar este processo.";
  if (code === "23503")
    return "Um cliente ou responsável não está mais disponível. Atualize a página e confira a seleção.";
  if (code === "P0002") return "O processo não está mais disponível. Atualize a página.";
  return "Não foi possível salvar. Confira sua conexão e tente novamente.";
}
