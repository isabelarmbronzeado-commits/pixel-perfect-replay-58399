export type MembroCadastro = {
  id: string;
  email: string;
  nome_completo: string;
  oab_numero: string | null;
  oab_uf: string | null;
  telefone: string | null;
  ativo: boolean;
  papel: "admin" | "advogado";
};

export type CadastroErros = { nome?: string; oabNumero?: string; oabUf?: string };

export type CadastroCampos = { nome: string; oabNumero: string; oabUf: string };

// OAB pode ficar em branco; quando preenchida, precisa de número e UF válidos.
export function validarCadastroMembro(v: CadastroCampos): CadastroErros {
  const erros: CadastroErros = {};
  if (!v.nome.trim()) erros.nome = "Informe o nome completo.";
  const uf = v.oabUf.trim().toUpperCase();
  if (uf && !/^[A-Z]{2}$/.test(uf)) erros.oabUf = "UF deve ter 2 letras (ex.: PB).";
  const num = v.oabNumero.trim();
  if (num && !/^[0-9]{3,15}([./-][0-9A-Za-z]{1,8})?$/.test(num))
    erros.oabNumero = "Número da OAB inválido.";
  return erros;
}

export const cadastroPendente = (m: { nome_completo: string }) => !m.nome_completo.trim();
